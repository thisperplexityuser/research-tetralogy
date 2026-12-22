/**
 * Smart Extract — the five-layer, cause-aware extraction chain.
 *
 * Each layer returns a uniform outcome:
 *   ok    -> { ok: true, layer, status, title, content, fresh, provisional, extra }
 *   fail  -> { ok: false, kind: 'blocked'|'empty', layer, reason, status }
 *
 * Stage map (mirrors the Hermes smart-extract plugin):
 *   1  http-fetcher   local Node fetch, browser-shaped headers, no browser
 *   2  tavily         Tavily /extract from its own egress IP
 *   3  chrome-cdp     headless Chrome through CDP (JS shells, challenges)
 *   4  chrome || exa  parallel; Chrome wins (live); otherwise Firecrawl live
 *                     then Exa provisional (index/cache)
 *   5  wayback / archive.today   dated snapshot as the last resort
 *
 * A blocked stage 1 response goes to Tavily first; an empty (JS shell) stage 1
 * response skips Tavily and goes straight to Chrome, because Tavily cannot
 * render JavaScript. Every accepted payload passes the shared gate.
 */

import { classifyVendorError, contentVerdict } from './gate.js'
import { extractTitle, htmlToText, looksLikeHtml } from './html.js'
import { readText, throwIfAborted, withTimeout } from './http.js'
import { chromeFetch } from './cdp.js'
import { tavilyExtract } from './tavily.js'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const DEFAULTS = {
  fetcherTimeoutMs: 25_000,
  tavilyExtractTimeoutMs: 45_000,
  chromeTimeoutMs: 30_000,
  firecrawlTimeoutMs: 60_000,
  archiveTimeoutMs: 8_000,
  maxContentChars: 100_000,
}

const ARCHIVE_HOSTS = ['archive.ph', 'archive.md', 'archive.li', 'archive.is']

function num(v, d) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : d
}

function ok(layer, { status = null, title = '', content = '', fresh = true, provisional = false, extra = {} }) {
  return { ok: true, kind: 'ok', layer, reason: '', status, title, content, fresh, provisional, extra }
}

function fail(layer, kind, reason, status = null, extra = {}) {
  return { ok: false, kind, layer, reason, status, title: '', content: '', fresh: false, provisional: false, extra }
}

function short(value, limit = 200) {
  return String(value ?? '').replace(/\s+/g, ' ').slice(0, limit)
}

/* ------------------------------------------------------------------ stage 1 */

async function stageHttp(url, opts) {
  const layer = 'http-fetcher'
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'user-agent': UA,
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
        'accept-language': 'en-US,en;q=0.9',
        'cache-control': 'no-cache',
      },
      signal: withTimeout(opts.signal, opts.fetcherTimeoutMs),
    })
    const contentType = res.headers.get('content-type') ?? ''
    let body = await readText(res, 3_000_000)
    if (!body) return fail(layer, res.status >= 400 ? 'blocked' : 'empty', res.status >= 400 ? `http_${res.status}` : 'empty_body', res.status)
    const isHtml = looksLikeHtml(contentType, body)
    const text = isHtml ? htmlToText(body) : body.trim()
    const title = isHtml ? extractTitle(body) : ''
    let [kind, reason] = contentVerdict(res.status, text)
    if (kind === 'ok' && isHtml && body.length >= 4000 && /<script/i.test(body) && text.length < body.length * 0.06) {
      kind = 'empty'
      reason = 'js_shell_heuristic'
    }
    if (kind !== 'ok') return fail(layer, kind, reason, res.status)
    return ok(layer, { status: res.status, title, content: text, fresh: true, extra: { finalUrl: res.url || url } })
  } catch (err) {
    if (opts.signal?.aborted) throw err
    return fail(layer, 'blocked', `request_error:${err?.name ?? 'Error'}`)
  }
}

/* ------------------------------------------------------------------ stage 2 */

async function stageTavily(url, opts) {
  const layer = 'tavily'
  if (!opts.keys?.tavily) return fail(layer, 'blocked', 'missing_key')
  try {
    const r = await tavilyExtract({ url, apiKey: opts.keys.tavily, signal: opts.signal, timeoutMs: opts.tavilyExtractTimeoutMs })
    const content = String(r.content ?? '').trim()
    const [kind, reason] = contentVerdict(null, content)
    if (kind !== 'ok') return fail(layer, 'blocked', reason)
    return ok(layer, { title: r.title || '', content, fresh: true, extra: { finalUrl: r.url || url } })
  } catch (err) {
    if (opts.signal?.aborted) throw err
    return fail(layer, 'blocked', classifyVendorError(err), null, { vendorError: short(err) })
  }
}

/* ------------------------------------------------------------------ stage 3 */

async function stageChrome(url, opts) {
  const layer = 'chrome-cdp'
  try {
    const page = await chromeFetch(url, { cdpUrl: opts.cdpUrl, timeoutMs: opts.chromeTimeoutMs, signal: opts.signal })
    const [kind, reason] = contentVerdict(page.status, page.text)
    if (kind !== 'ok') return fail(layer, 'blocked', reason, page.status)
    return ok(layer, { status: page.status, title: page.title, content: page.text, fresh: true, extra: { finalUrl: page.url || url } })
  } catch (err) {
    if (opts.signal?.aborted) throw err
    return fail(layer, 'blocked', `chrome_error:${short(err?.message ?? err, 120)}`)
  }
}

/* ------------------------------------------------------------------ exa     */

async function stageExa(url, opts) {
  const layer = 'exa'
  const key = (opts.keys?.exa ?? '').trim()
  if (!key) return fail(layer, 'blocked', 'missing_key')
  try {
    const res = await fetch('https://api.exa.ai/contents', {
      method: 'POST',
      headers: { 'x-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ urls: [url], text: true }),
      signal: withTimeout(opts.signal, 45_000),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      return fail(layer, 'blocked', `http_${res.status}:${short(body, 120)}`)
    }
    const data = await res.json()
    const hits = Array.isArray(data?.results) ? data.results : []
    const hit = hits[0]
    if (!hit) return fail(layer, 'blocked', 'no_result')
    const content = String(hit.text ?? '').trim()
    const [kind, reason] = contentVerdict(null, content)
    if (kind !== 'ok') return fail(layer, 'blocked', reason)
    // Exa may answer from its own index/cache; never label it as live.
    return ok(layer, { title: String(hit.title ?? ''), content, fresh: false, extra: { finalUrl: hit.url || url } })
  } catch (err) {
    if (opts.signal?.aborted) throw err
    return fail(layer, 'blocked', classifyVendorError(err), null, { vendorError: short(err) })
  }
}

/* ------------------------------------------------------------------ firecrawl */

async function stageFirecrawl(url, opts) {
  const layer = 'firecrawl'
  const key = (opts.keys?.firecrawl ?? '').trim()
  if (!key) return fail(layer, 'blocked', 'missing_key')
  try {
    const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, formats: ['markdown'] }),
      signal: withTimeout(opts.signal, opts.firecrawlTimeoutMs),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      return fail(layer, 'blocked', `http_${res.status}:${short(body, 120)}`)
    }
    const data = await res.json()
    if (!data?.success) {
      return fail(layer, 'blocked', classifyVendorError(data?.error), null, { vendorError: short(data?.error) })
    }
    const page = data?.data ?? {}
    const content = String(page.markdown ?? page.content ?? '').trim()
    const [kind, reason] = contentVerdict(null, content)
    if (kind !== 'ok') return fail(layer, 'blocked', reason)
    const meta = page.metadata ?? {}
    return ok(layer, { title: String(meta.title ?? ''), content, fresh: true, extra: { finalUrl: meta.sourceURL || url } })
  } catch (err) {
    if (opts.signal?.aborted) throw err
    return fail(layer, 'blocked', classifyVendorError(err), null, { vendorError: short(err) })
  }
}

/* ------------------------------------------------------------------ archive */

async function fetchArchiveCopy(target, opts, timeoutMs = opts.archiveTimeoutMs) {
  const res = await fetch(target, {
    redirect: 'follow',
    headers: { 'user-agent': UA, 'accept': 'text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5' },
    signal: withTimeout(opts.signal, timeoutMs),
  })
  let body = await readText(res, 3_000_000)
  const isHtml = looksLikeHtml(res.headers.get('content-type') ?? '', body)
  const text = isHtml ? htmlToText(body) : body.trim()
  const [kind, reason] = contentVerdict(res.status, text)
  if (kind !== 'ok') return null
  return { status: res.status, title: isHtml ? extractTitle(body) : '', content: text, finalUrl: res.url || target }
}

async function stageArchive(url, opts) {
  throwIfAborted(opts.signal)
  const wayback = `https://archive.org/wayback/available?url=${encodeURIComponent(url)}`
  try {
    const metaRes = await fetch(wayback, {
      headers: { 'user-agent': UA },
      signal: withTimeout(opts.signal, opts.archiveTimeoutMs),
    })
    if (metaRes.ok) {
      const meta = await metaRes.json()
      const snap = meta?.archived_snapshots?.closest
      if (snap?.available && snap.url) {
        const copy = await fetchArchiveCopy(snap.url, opts)
        if (copy) {
          return ok('wayback', {
            status: copy.status, title: copy.title, content: copy.content, fresh: false,
            extra: { finalUrl: copy.finalUrl, snapshot: snap.timestamp || '' },
          })
        }
      }
    }
  } catch (err) {
    if (opts.signal?.aborted) throw err
    /* try archive.today */
  }
  for (const host of ARCHIVE_HOSTS) {
    throwIfAborted(opts.signal)
    try {
      const copy = await fetchArchiveCopy(`https://${host}/newest/${url}`, opts)
      if (copy) {
        return ok('archive-today', {
          status: copy.status, title: copy.title, content: copy.content, fresh: false,
          extra: { finalUrl: copy.finalUrl },
        })
      }
    } catch (err) {
      if (opts.signal?.aborted) throw err
    }
  }
  throwIfAborted(opts.signal)
  return fail('archive', 'blocked', 'no_archive_copy')
}

/* ------------------------------------------------------------------ builder */

function annotate(outcome, attempts, opts, provisional = false) {
  const fresh = Boolean(outcome.fresh) && !provisional
  let freshness = 'live'
  if (provisional) freshness = 'provisional, may come from the vendor index/cache'
  else if (!fresh) freshness = outcome.layer === 'wayback' || outcome.layer === 'archive-today' ? 'snapshot, not a live page' : 'not guaranteed live'
  const meta = [`layer=${outcome.layer}`, `freshness=${freshness}`]
  if (outcome.extra?.snapshot) meta.push(`snapshot=${outcome.extra.snapshot}`)
  if (provisional) meta.push('provisional=true')
  let content = String(outcome.content ?? '')
  let truncated = false
  if (content.length > opts.maxContentChars) {
    content = content.slice(0, opts.maxContentChars)
    truncated = true
  }
  const text = `[smart-extract ${meta.join(' | ')}]\n\n${content}`
  return {
    ok: true,
    url: outcome.extra?.finalUrl || '',
    title: outcome.title || '',
    layer: outcome.layer,
    fresh,
    provisional,
    content,
    text,
    truncated,
    attempts,
  }
}

function attemptsSummary(attempts) {
  return attempts.map((a) => `${a.stage}=${a.ok ? 'ok' : a.reason}`).join(', ')
}

async function archiveOrError(url, opts, attempts) {
  let arch
  try {
    arch = await stageArchive(url, opts)
  } catch (err) {
    if (opts.signal?.aborted) throw err
    arch = fail('archive', 'blocked', `request_error:${err?.name ?? 'Error'}`)
  }
  attempts.push({ stage: 'archive', ok: arch.ok, kind: arch.kind, reason: arch.reason })
  if (arch.ok) return annotate(arch, attempts, opts, false)
  return {
    ok: false,
    url,
    content: '',
    text: '',
    attempts,
    error: 'All extraction stages failed (http-fetcher -> tavily -> chrome -> exa/firecrawl -> archive). '
      + `Attempts: ${attemptsSummary(attempts)}. `
      + 'The site is likely blocking this server\'s datacenter IP; report this honestly to the user instead of guessing.',
  }
}

/* ------------------------------------------------------------------ entry */

/**
 * Extract one URL through the five-layer chain.
 * @param {string} url
 * @param {object} options - keys, cdpUrl, signal, per-layer timeouts, maxContentChars
 */
export async function extractUrl(url, options = {}) {
  const opts = {
    fetcherTimeoutMs: num(options.fetcherTimeoutMs, DEFAULTS.fetcherTimeoutMs),
    tavilyExtractTimeoutMs: num(options.tavilyExtractTimeoutMs, DEFAULTS.tavilyExtractTimeoutMs),
    chromeTimeoutMs: num(options.chromeTimeoutMs, DEFAULTS.chromeTimeoutMs),
    firecrawlTimeoutMs: num(options.firecrawlTimeoutMs, DEFAULTS.firecrawlTimeoutMs),
    archiveTimeoutMs: num(options.archiveTimeoutMs, DEFAULTS.archiveTimeoutMs),
    maxContentChars: num(options.maxContentChars, DEFAULTS.maxContentChars),
    cdpUrl: options.cdpUrl || 'http://127.0.0.1:9222',
    keys: options.keys ?? {},
    signal: options.signal,
  }
  const attempts = []
  const add = (stage, outcome) => attempts.push({ stage, ok: outcome.ok, kind: outcome.kind, reason: outcome.reason })

  throwIfAborted(opts.signal)

  // Stage 1 — local HTTP fetcher.
  const s1 = await stageHttp(url, opts)
  add('http-fetcher', s1)
  if (s1.ok) return annotate(s1, attempts, opts, false)

  if (s1.kind === 'empty') {
    // Stage 3 — 200 but no readable text: a JS shell; Tavily cannot render it.
    const s3 = await stageChrome(url, opts)
    add('chrome-cdp', s3)
    if (s3.ok) return annotate(s3, attempts, opts, false)

    const exa = await stageExa(url, opts)
    add('exa', exa)
    if (exa.ok) {
      const fc = await stageFirecrawl(url, opts)
      add('firecrawl', fc)
      if (fc.ok) return annotate(fc, attempts, opts, false)
      return annotate(exa, attempts, opts, true)
    }
    const fc = await stageFirecrawl(url, opts)
    add('firecrawl', fc)
    if (fc.ok) return annotate(fc, attempts, opts, false)
    return archiveOrError(url, opts, attempts)
  }

  // Stage 2 — fetcher saw a gate (4xx / challenge): let Tavily try from its IP.
  const s2 = await stageTavily(url, opts)
  add('tavily', s2)
  if (s2.ok) return annotate(s2, attempts, opts, false)

  // Stage 4 — Chrome || Exa in parallel; Chrome is the live reference.
  const [chromeOutcome, exaOutcome] = await Promise.all([stageChrome(url, opts), stageExa(url, opts)])
  add('chrome-cdp', chromeOutcome)
  add('exa', exaOutcome)

  if (chromeOutcome.ok) return annotate(chromeOutcome, attempts, opts, false)

  if (exaOutcome.ok) {
    const fc = await stageFirecrawl(url, opts)
    add('firecrawl', fc)
    if (fc.ok) return annotate(fc, attempts, opts, false)
    return annotate(exaOutcome, attempts, opts, true)
  }

  const fc = await stageFirecrawl(url, opts)
  add('firecrawl', fc)
  if (fc.ok) return annotate(fc, attempts, opts, false)
  return archiveOrError(url, opts, attempts)
}
