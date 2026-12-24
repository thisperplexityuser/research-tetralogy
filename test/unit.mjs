// Unit tests — run with `node --test test/unit.mjs` (Node >= 22, no deps,
// no network: every provider request is served by a mocked global fetch).
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { contentVerdict, classifyVendorError } from '../lib/gate.js'
import { htmlToText, extractTitle, decodeEntities } from '../lib/html.js'
import { snapshotOf } from '../lib/config.js'
import { PROVIDERS, DEFAULT_SEARCH_STAGES, DEFAULT_FETCH_STAGES, MAX_KEYS_PER_PROVIDER } from '../lib/catalog.js'
import { normalizeStages, runStages } from '../lib/pipeline.js'
import { ProviderError } from '../lib/errors.js'
import { rotateKeys, resetKeyState, keyStateSnapshot } from '../lib/keyring.js'
import { resolveProviderKeys } from '../lib/credentials.js'
import { createOperation } from '../lib/operation.js'
import { mergeSearchResults, dedupeSources } from '../lib/providers/common.js'
import { formatExtractResults } from '../lib/format.js'
import { extractUrl } from '../lib/extract.js'
import { createSearchProvider } from '../lib/search-provider.js'
import { createFetchProvider } from '../lib/fetch-provider.js'
import { registerWebExtractTool } from '../lib/tool.js'
import { searchKeenable } from '../lib/providers/search/keenable.js'
import { searchAnySearch } from '../lib/providers/search/anysearch.js'
import { searchExa } from '../lib/providers/search/exa.js'
import { searchFirecrawl } from '../lib/providers/search/firecrawl.js'
import { searchLinkup } from '../lib/providers/search/linkup.js'
import { searchOutcrawl } from '../lib/providers/search/outcrawl.js'
import { searchYoucom } from '../lib/providers/search/youcom.js'
import { searchSerpapi } from '../lib/providers/search/serpapi.js'
import { searchDdg, searchBing, searchYouFree, searchKeenableMcp, searchExaMcp } from '../lib/providers/search/keyless.js'
import { fetchKeenable } from '../lib/providers/fetch/keenable.js'
import { fetchAnySearch } from '../lib/providers/fetch/anysearch.js'
import { fetchFirecrawl } from '../lib/providers/fetch/firecrawl.js'
import { fetchExa } from '../lib/providers/fetch/exa.js'
import { fetchZenrows } from '../lib/providers/fetch/zenrows.js'
import { fetchScrapingAnt } from '../lib/providers/fetch/scrapingant.js'
import { fetchScrapfly } from '../lib/providers/fetch/scrapfly.js'
import { fetchScraperApi } from '../lib/providers/fetch/scraperapi.js'
import { fetchJina } from '../lib/providers/fetch/jina.js'
import { fetchYoucom } from '../lib/providers/fetch/youcom.js'
import { fetchLinkup } from '../lib/providers/fetch/linkup.js'
import { fetchOutcrawl } from '../lib/providers/fetch/outcrawl.js'
import { fetchDirect } from '../lib/providers/fetch/direct.js'
import { fetchArchive } from '../lib/providers/fetch/archive.js'

const LONG = 'This is a plain readable paragraph with more than fifty characters of useful text. '

function settings(overrides = {}) {
  return { ...snapshotOf({}), ...overrides }
}

function rt(settingsObj = settings(), key = 'test-key') {
  return {
    settings: settingsObj,
    signal: undefined,
    timeoutMs: 30_000,
    withKeys: async (_provider, run) => run(key === null ? null : { value: key, ref: null, source: 'test' }),
  }
}

function fakeCtx(refs = {}) {
  return {
    get(name) {
      if (name !== 'credentials') return undefined
      return {
        resolve: async (ref) => (refs[ref] !== undefined ? { value: refs[ref], source: 'file' } : undefined),
      }
    },
  }
}

async function withFetchMock(mock, fn) {
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const result = await mock(String(url), init)
    if (result instanceof Response) return result
    if (typeof result === 'string') return new Response(result, { status: 200, headers: { 'content-type': 'text/html' } })
    return new Response(JSON.stringify(result.body ?? result), {
      status: result.status ?? 200,
      headers: { 'content-type': 'application/json' },
    })
  }
  try {
    return await fn()
  } finally {
    globalThis.fetch = original
  }
}

function server() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      if (req.url === '/plain') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(`<html><head><title>Plain Page</title></head><body><h1>Hello</h1><p>${LONG}${LONG}</p></body></html>`)
      } else if (req.url === '/blocked') {
        res.writeHead(403, { 'content-type': 'text/html' })
        res.end(`<html><head><title>Just a moment...</title></head><body><p>Checking your browser before accessing. ${LONG}</p></body></html>`)
      } else if (req.url === '/short') {
        res.writeHead(200, { 'content-type': 'text/plain' })
        res.end('hi')
      } else {
        res.writeHead(404, { 'content-type': 'text/html' })
        res.end('<h1>not found</h1>')
      }
    })
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }))
  })
}

/* ------------------------------------------------------------------ gate/html */

test('gate: verdicts and error classification', () => {
  assert.deepEqual(contentVerdict(200, LONG), ['ok', ''])
  assert.deepEqual(contentVerdict(200, 'Just a moment... ' + LONG), ['blocked', 'challenge_marker'])
  assert.deepEqual(contentVerdict(404, LONG), ['blocked', 'http_404'])
  assert.deepEqual(contentVerdict(200, 'short'), ['empty', 'short_text'])
  assert.deepEqual(contentVerdict(undefined, 'short'), ['blocked', 'short_or_empty'])
  assert.equal(classifyVendorError('HTTP 401 invalid api key'), 'auth_error')
  assert.equal(classifyVendorError('quota exceeded'), 'quota_exceeded')
})

test('html: text, title, entities', () => {
  const html = '<html><head><title> A &amp; B </title><style>.x{}</style></head><body><script>x()</script><p>Hello&nbsp;world</p><p>Second &#39;line&#39;</p></body></html>'
  assert.equal(extractTitle(html), 'A & B')
  assert.equal(decodeEntities('a &lt; b &#x41;'), 'a < b A')
  const text = htmlToText(html)
  assert.match(text, /Hello world/)
  assert.match(text, /Second 'line'/)
  assert.doesNotMatch(text, /x\(\)/)
  assert.doesNotMatch(text, /\.x\{\}/)
})

/* -------------------------------------------------------------- config/catalog */

test('config: defaults include ordered stages and schema accepts arrays', () => {
  const s = snapshotOf({})
  assert.equal(s.searchStages.length, DEFAULT_SEARCH_STAGES.length)
  assert.equal(s.fetchStages.length, DEFAULT_FETCH_STAGES.length)
  assert.equal(s.keyCooldownMs, 24 * 60 * 60 * 1000)
  const custom = snapshotOf({
    searchStages: [{ providers: ['tavily', 'exa'] }],
    fetchStages: [],
  })
  assert.deepEqual(custom.searchStages, [{ providers: ['tavily', 'exa'] }])
  assert.deepEqual(custom.fetchStages, [])
})

test('catalog: provider sections, key refs and defaults are valid', () => {
  for (const [id, meta] of Object.entries(PROVIDERS)) {
    assert.ok(meta.title, `${id} title`)
    assert.ok(meta.sections.length > 0, `${id} sections`)
    if (meta.keyless) assert.equal(meta.keyRef, undefined)
    if (meta.keyRef) assert.match(meta.keyRef, /^RST_[A-Z0-9_]+$/)
  }
  for (const stage of DEFAULT_SEARCH_STAGES) {
    for (const id of stage.providers) assert.ok(PROVIDERS[id]?.sections.includes('search'), `${id} search`)
  }
  for (const stage of DEFAULT_FETCH_STAGES) {
    for (const id of stage.providers) assert.ok(PROVIDERS[id]?.sections.includes('fetch'), `${id} fetch`)
  }
  assert.equal(MAX_KEYS_PER_PROVIDER, 10)
})

test('client catalog mirrors host catalog and default stages', () => {
  const file = fs.readFileSync(fileURLToPath(new URL('../client/index.js', import.meta.url)), 'utf8')
  const start = file.indexOf('/* CATALOG_START */')
  const end = file.indexOf('/* CATALOG_END */', start)
  assert.ok(start > 0 && end > start, 'catalog markers')
  const body = file.slice(start, end)
  const catalogMatch = body.match(/const CATALOG = (\[[\s\S]*?\])\n\s*const DEFAULT_STAGES/)
  const defaultStart = body.indexOf('const DEFAULT_STAGES = ')
  const defaultEnd = body.length
  assert.ok(catalogMatch, 'client catalog literal')
  assert.ok(defaultStart > 0 && defaultEnd > defaultStart, 'client default stages literal')
  const clientCatalog = JSON.parse(catalogMatch[1])
  const clientDefault = JSON.parse(body.slice(defaultStart + 'const DEFAULT_STAGES = '.length, defaultEnd).trim().replace(/;\s*$/, ''))
  const hostCatalog = Object.entries(PROVIDERS).map(([id, m]) => ({
    id, title: m.title, sections: m.sections, keyRef: m.keyRef ?? null,
    keyless: Boolean(m.keyless), optionalKey: Boolean(m.optionalKey),
    description: m.description ?? '', signup: m.signup ?? null,
  }))
  assert.deepEqual(clientCatalog, hostCatalog)
  assert.deepEqual(clientDefault, { search: DEFAULT_SEARCH_STAGES, fetch: DEFAULT_FETCH_STAGES })
})

/* ------------------------------------------------------------------ pipeline */

test('pipeline: stage order stops at the first successful stage', async () => {
  const calls = []
  const adapters = {
    a: async () => { calls.push('a'); return { v: 'a' } },
    b: async () => { calls.push('b'); return { v: 'b' } },
  }
  const out = await runStages({
    stages: [{ providers: ['a'] }, { providers: ['b'] }],
    adapters,
    request: {},
    runtime: {},
    timeoutMs: 1000,
  })
  assert.equal(out.ok, true)
  assert.equal(out.stage, 1)
  assert.deepEqual(out.results.map((r) => r.provider), ['a'])
  assert.deepEqual(calls, ['a'])
})

test('pipeline: providers in one stage run in parallel and all results are returned', async () => {
  const adapters = {
    a: async () => ({ v: 'a' }),
    b: async () => ({ v: 'b' }),
    c: async () => { throw new Error('boom') },
  }
  const started = []
  adapters.slow = async () => { started.push('slow'); return { v: 'slow' } }
  const out = await runStages({
    stages: [{ providers: ['a', 'b', 'c', 'slow'] }],
    adapters,
    request: {},
    runtime: {},
    timeoutMs: 1000,
  })
  assert.equal(out.ok, true)
  assert.equal(out.results.length, 3)
  assert.deepEqual(out.results.map((r) => r.provider).sort(), ['a', 'b', 'slow'])
  assert.equal(out.attempts.find((a) => a.provider === 'c').ok, false)
})

test('pipeline: failed stage continues to the next stage', async () => {
  const adapters = {
    a: async () => { throw new Error('fail') },
    b: async () => ({ v: 'b' }),
  }
  const out = await runStages({
    stages: [{ providers: ['a'] }, { providers: ['b'] }],
    adapters,
    request: {},
    runtime: {},
    timeoutMs: 1000,
  })
  assert.equal(out.ok, true)
  assert.equal(out.stage, 2)
  assert.equal(out.results[0].provider, 'b')
})

test('pipeline: timeout skips provider and moves to the next stage', async () => {
  const adapters = {
    slow: async (_req, r) => new Promise((_, reject) => {
      r.signal.addEventListener('abort', () => reject(r.signal.reason), { once: true })
    }),
    fast: async () => ({ v: 'fast' }),
  }
  const out = await runStages({
    stages: [{ providers: ['slow'] }, { providers: ['fast'] }],
    adapters,
    request: {},
    runtime: {},
    timeoutMs: 30,
  })
  assert.equal(out.ok, true)
  assert.equal(out.results[0].provider, 'fast')
  assert.equal(out.attempts[0].code, 'timeout')
})

test('pipeline: all stages failing returns ok=false with attempts', async () => {
  const adapters = { a: async () => { throw new Error('fail') } }
  const out = await runStages({
    stages: [{ providers: ['a'] }],
    adapters,
    request: {},
    runtime: {},
    timeoutMs: 1000,
  })
  assert.equal(out.ok, false)
  assert.equal(out.results.length, 0)
  assert.equal(out.attempts.length, 1)
  assert.equal(out.attempts[0].provider, 'a')
})

test('normalizeStages: filters unknown/section-mismatched providers and dedupes', () => {
  const stages = normalizeStages(
    [{ providers: ['tavily', 'zenrows', 'nope', 'tavily'] }, { providers: [] }, { providers: ['exa'] }],
    'search',
    DEFAULT_SEARCH_STAGES,
  )
  assert.deepEqual(stages, [{ providers: ['tavily'] }, { providers: ['exa'] }])
  assert.deepEqual(normalizeStages([], 'search', DEFAULT_SEARCH_STAGES), [])
  assert.deepEqual(normalizeStages(undefined, 'search', DEFAULT_SEARCH_STAGES), DEFAULT_SEARCH_STAGES)
})

/* ------------------------------------------------------------------- keyring */

test('keyring: rotates keys on quota/auth and cools the failed key', async () => {
  resetKeyState()
  let now = 1000
  const keys = [
    { value: 'k1', ref: 'R1', source: 'test' },
    { value: 'k2', ref: 'R2', source: 'test' },
  ]
  const attempts = []
  const result = await rotateKeys('tavily', keys, async (key) => {
    attempts.push(key.value)
    if (key.value === 'k1') throw Object.assign(new Error('quota exceeded'), { code: 'quota_exceeded' })
    return 'ok'
  }, { cooldownMs: 10000, errorCooldownMs: 100, now: () => now })
  assert.equal(result, 'ok')
  assert.deepEqual(attempts, ['k1', 'k2'])
  assert.equal(keyStateSnapshot().tavily.cooled, 1)

  // next call should start at k2 (round-robin) and not try cooled k1
  now = 2000
  const second = await rotateKeys('tavily', keys, async (key) => key.value, { cooldownMs: 10000, now: () => now })
  assert.equal(second, 'k2')

  // after cooldown expires, k1 is available again
  now = 20000
  const third = await rotateKeys('tavily', keys, async (key) => key.value, { cooldownMs: 10000, now: () => now })
  assert.ok(third === 'k1' || third === 'k2')
})

test('keyring: all keys cooling down throws keys_exhausted', async () => {
  resetKeyState()
  const keys = [{ value: 'a', ref: null, source: 'test' }, { value: 'b', ref: null, source: 'test' }]
  await assert.rejects(
    () => rotateKeys('exa', keys, async () => { throw new Error('HTTP 401 invalid api key') }, { cooldownMs: 10000, now: () => 1 }),
    (err) => err.code === 'auth_error',
  )
  await assert.rejects(
    () => rotateKeys('exa', keys, async () => 'never', { cooldownMs: 10000, now: () => 2 }),
    (err) => err.code === 'keys_exhausted',
  )
})

test('keyring: a non-key error does not rotate keys', async () => {
  resetKeyState()
  const keys = [{ value: 'a', ref: null, source: 'test' }, { value: 'b', ref: null, source: 'test' }]
  let calls = 0
  await assert.rejects(
    () => rotateKeys('firecrawl', keys, async () => { calls += 1; throw new ProviderError('blocked', 'blocked') }, { now: () => 1 }),
    (err) => err.code === 'blocked',
  )
  assert.equal(calls, 1)
})

test('credentials: reads RST_* refs, falls back to legacy config key, dedupes', async () => {
  const ctx = fakeCtx({
    RST_TAVILY_KEY_1: 'ref-key-1',
    RST_TAVILY_KEY_2: 'ref-key-2',
    RST_TAVILY_KEY_4: 'ref-key-1',
  })
  const s = settings({ tavilyApiKey: 'legacy-key' })
  const keys = await resolveProviderKeys(ctx, 'tavily', s)
  assert.deepEqual(keys.map((k) => k.value), ['ref-key-1', 'ref-key-2'])
  const legacyCtx = fakeCtx({})
  const legacy = await resolveProviderKeys(legacyCtx, 'tavily', s)
  assert.deepEqual(legacy.map((k) => k.value), ['legacy-key'])
  const none = await resolveProviderKeys(fakeCtx({}), 'zenrows', settings())
  assert.deepEqual(none, [])
  const keyless = await resolveProviderKeys(fakeCtx({}), 'direct', settings())
  assert.deepEqual(keyless, [])
})

test('operation: keyless runs without key; keyed missing key throws missing_key', async () => {
  const op = createOperation(fakeCtx({}), settings())
  const keyless = await op.withKeys('direct', async (key) => key)
  assert.equal(keyless, null)
  await assert.rejects(() => op.withKeys('tavily', async () => 'x'), (err) => err.code === 'missing_key')
  const optional = await op.withKeys('jina', async (key) => key)
  assert.equal(optional, null)
})

/* ------------------------------------------------------------------ search */

test('search: container adapter shapes map to normalized sources', async () => {
  const s = settings()
  const requests = []
  await withFetchMock(async (url, init) => {
    requests.push({ url, init, body: init.body ? JSON.parse(init.body) : null })
    if (url.includes('keenable')) return { results: [{ url: 'https://a.test/1', title: 'A', snippet: 'aa', published_at: '2026-01-02' }] }
    if (url.includes('anysearch')) return { code: 0, data: { results: [{ url: 'https://b.test/2', title: 'B', snippet: 'bb' }] } }
    if (url.includes('exa')) return { results: [{ url: 'https://c.test/3', title: 'C', highlights: ['cc'], publishedDate: '2026-02-03' }] }
    if (url.includes('firecrawl')) return { success: true, data: { web: [{ url: 'https://d.test/4', title: 'D', description: 'dd' }] } }
    if (url.includes('linkup')) return { results: [{ url: 'https://e.test/5', name: 'E', content: 'ee', publishedAt: '2026-03-04' }] }
    if (url.includes('outcrawl')) return { results: [{ url: 'https://f.test/6', title: 'F', snippet: 'ff' }] }
    if (url.includes('ydc-index')) return { results: { web: [{ url: 'https://g.test/7', title: 'G', snippets: ['gg'] }] } }
    if (url.includes('serpapi')) return { organic_results: [{ link: 'https://h.test/8', title: 'H', snippet: 'hh' }] }
    return {}
  }, async () => {
    const k = await searchKeenable({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(k.sources[0].url, 'https://a.test/1')
    assert.equal(requests[0].init.headers['x-api-key'], 'test-key')
    assert.equal(requests[0].body.mode, 'realtime')
    const any = await searchAnySearch({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(any.sources[0].url, 'https://b.test/2')
    assert.equal(requests[1].init.headers.authorization, 'Bearer test-key')
    const ex = await searchExa({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(ex.sources[0].snippet, 'cc')
    assert.equal(requests[2].init.headers['x-api-key'], 'test-key')
    const fc = await searchFirecrawl({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(fc.sources[0].url, 'https://d.test/4')
    const lu = await searchLinkup({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(lu.sources[0].title, 'E')
    assert.equal(requests[4].body.outputType, 'searchResults')
    const oc = await searchOutcrawl({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(oc.sources[0].url, 'https://f.test/6')
    assert.equal(requests[5].body.limit, 5)
    const you = await searchYoucom({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(you.sources[0].snippet, 'gg')
    const serp = await searchSerpapi({ query: 'q', maxResults: 5 }, rt(s))
    assert.equal(serp.sources[0].url, 'https://h.test/8')
  })
})

test('search keyless: DDG, Bing, You free, Keenable MCP, Exa MCP parse results', async () => {
  const s = settings()
  await withFetchMock(async (url) => {
    if (url.includes('duckduckgo')) {
      return `<div class="result results_links"><a class="result__a" href="//duckduckgo.com/l/?uddg=${encodeURIComponent('https://ddg.test/1')}">DDG title</a><a class="result__snippet">DDG snippet</a></div></div></div>`
    }
    if (url.includes('bing.com')) {
      return `<li class="b_algo"><h2><a href="https://bing.test/2">Bing title</a></h2><p>Bing snippet</p></li>`
    }
    if (url.includes('api.you.com')) {
      return { results: { web: [{ url: 'https://you.test/3', title: 'You', snippets: ['YS'] }] } }
    }
    if (url.includes('keenable.ai/mcp')) {
      return { result: { content: [{ type: 'text', text: 'Title: K title\nURL: https://k.test/4\nSnippets:\nK snippet' }] } }
    }
    if (url.includes('mcp.exa.ai')) {
      return { result: { content: [{ type: 'text', text: 'Title: Exa title\nURL: https://exa.test/5\nPublished: 2026-01-01\nHighlights:\nExa snippet' }] } }
    }
    return {}
  }, async () => {
    assert.equal((await searchDdg({ query: 'q', maxResults: 5 }, rt(s))).sources[0].url, 'https://ddg.test/1')
    assert.equal((await searchBing({ query: 'q', maxResults: 5 }, rt(s))).sources[0].url, 'https://bing.test/2')
    assert.equal((await searchYouFree({ query: 'q', maxResults: 5 }, rt(s))).sources[0].url, 'https://you.test/3')
    assert.equal((await searchKeenableMcp({ query: 'q', maxResults: 5 }, rt(s))).sources[0].url, 'https://k.test/4')
    assert.equal((await searchExaMcp({ query: 'q', maxResults: 5 }, rt(s))).sources[0].url, 'https://exa.test/5')
  })
})

test('mergeSearchResults: dedupes URLs and labels provider answers', () => {
  const merged = mergeSearchResults([
    { provider: 'tavily', value: { sources: [{ url: 'https://x.test/a/', title: 'X' }], content: 'answer 1' } },
    { provider: 'exa', value: { sources: [{ url: 'https://x.test/a', title: 'X2' }, { url: 'https://y.test' }] } },
  ])
  assert.equal(merged.sources.length, 2)
  assert.match(merged.content, /\[tavily\]/)
  assert.match(merged.content, /answer 1/)
})

test('smart-search: parallel stage merges both providers and stops before later stages', async () => {
  resetKeyState()
  const ctx = fakeCtx({ RST_TAVILY_KEY_1: 't-key', RST_EXA_KEY_1: 'e-key' })
  const s = settings({
    searchStages: [{ providers: ['tavily', 'exa'] }, { providers: ['direct'] }],
  })
  let laterCalled = false
  const provider = createSearchProvider({ ctx, settings: () => s })
  await withFetchMock(async (url) => {
    if (url.includes('tavily')) return { answer: 'tavily answer', results: [{ url: 'https://t.test/1', title: 'T', content: 'tt' }] }
    if (url.includes('exa.ai')) return { results: [{ url: 'https://e.test/2', title: 'E', highlights: ['ee'] }] }
    laterCalled = true
    return {}
  }, async () => {
    const out = await provider.search({ query: 'q', maxResults: 5 }, new AbortController().signal)
    assert.equal(out.sources.length, 2)
    assert.match(out.content, /\[tavily\]/)
    assert.match(out.content, /smart-search providers: tavily, exa/)
    assert.equal(laterCalled, false)
  })
})

/* ------------------------------------------------------------------- fetch */

test('fetch adapters: API requests and response mapping (mocked fetch)', async () => {
  const s = settings()
  const seen = []
  await withFetchMock(async (url, init) => {
    seen.push({ url, init })
    if (url.includes('keenable.ai/v1/fetch')) return { results: [{ url, title: 'K', content: LONG }] }
    if (url.includes('anysearch.com/v1/extract')) return { code: 0, data: { url, title: 'A', content: LONG } }
    if (url.includes('firecrawl.dev')) return { success: true, data: { markdown: LONG, metadata: { title: 'F', sourceURL: 'https://f.test' } } }
    if (url.includes('exa.ai/contents')) return { results: [{ url, title: 'E', text: LONG }] }
    if (url.includes('zenrows.com')) return LONG
    if (url.includes('scrapingant.com')) return `<html><head><title>S</title></head><body><p>${LONG}</p></body></html>`
    if (url.includes('scrapfly.io')) return { result: { content: `<html><head><title>SF</title></head><body><p>${LONG}</p></body></html>`, content_type: 'text/html' }, status_code: 200 }
    if (url.includes('scraperapi.com')) return `<html><head><title>SA</title></head><body><p>${LONG}</p></body></html>`
    if (url.includes('r.jina.ai')) return `Title: Jina\n\nURL Source: https://j.test\n\nMarkdown Content:\n${LONG}`
    if (url.includes('ydc-index.io/v1/contents')) return [{ url: 'https://y.test', title: 'Y', markdown: LONG }]
    if (url.includes('linkup.so/v1/fetch')) return { markdown: `# L\n${LONG}` }
    if (url.includes('outcrawl.ai/v1/scrape')) return { markdown: LONG, title: 'O', url: 'https://o.test' }
    return {}
  }, async () => {
    assert.equal((await fetchKeenable({ url: 'https://x.test' }, rt(s))).provider, 'keenable')
    assert.equal(seen[0].init.headers['x-api-key'], 'test-key')
    assert.equal(JSON.parse(seen[0].init.body).urls[0], 'https://x.test')
    assert.equal((await fetchAnySearch({ url: 'https://x.test' }, rt(s))).provider, 'anysearch')
    assert.equal((await fetchFirecrawl({ url: 'https://x.test' }, rt(s))).title, 'F')
    const ex = await fetchExa({ url: 'https://x.test' }, rt(s))
    assert.equal(ex.provisional, true)
    assert.equal((await fetchZenrows({ url: 'https://x.test' }, rt(s))).provider, 'zenrows')
    assert.equal((await fetchScrapingAnt({ url: 'https://x.test' }, rt(s))).provider, 'scrapingant')
    assert.equal((await fetchScrapfly({ url: 'https://x.test' }, rt(s))).provider, 'scrapfly')
    assert.equal((await fetchScraperApi({ url: 'https://x.test' }, rt(s))).provider, 'scraperapi')
    const jina = await fetchJina({ url: 'https://x.test' }, rt(s, null))
    assert.equal(jina.title, 'Jina')
    assert.equal((await fetchYoucom({ url: 'https://y.test' }, rt(s))).provider, 'youcom')
    assert.equal((await fetchLinkup({ url: 'https://x.test' }, rt(s))).title, 'L')
    assert.equal((await fetchOutcrawl({ url: 'https://x.test' }, rt(s))).title, 'O')
  })
})

test('fetch gate: challenge / short responses are rejected', async () => {
  const s = settings()
  await withFetchMock(async (url) => {
    if (url.includes('anysearch')) return { code: 0, data: { url, title: 'A', content: 'Just a moment... ' + LONG } }
    return { results: [{ url, title: 'K', content: 'short' }] }
  }, async () => {
    await assert.rejects(() => fetchKeenable({ url: 'https://x.test' }, rt(s)), (err) => err.code === 'empty')
    await assert.rejects(() => fetchAnySearch({ url: 'https://x.test' }, rt(s)), (err) => err.code === 'blocked')
  })
})

test('direct fetch and extract pipeline against a local server', async () => {
  const { srv, base } = await server()
  try {
    const s = settings({
      fetchStages: [{ providers: ['direct'] }],
      fetchProviderTimeoutMs: 5000,
    })
    const provider = createFetchProvider({ ctx: fakeCtx({}), settings: () => s })
    const out = await provider.fetch({ url: `${base}/plain` }, new AbortController().signal)
    assert.equal(out.statusCode, 200)
    assert.match(out.body.content, /smart-extract providers=direct/)
    assert.match(out.body.content, /Hello/)
    await assert.rejects(() => provider.fetch({ url: `${base}/blocked` }, new AbortController().signal), /All extraction providers failed/)
    await assert.rejects(() => provider.fetch({ url: `${base}/short` }, new AbortController().signal), /All extraction providers failed/)
  } finally {
    srv.close()
  }
})

test('fetch pipeline: parallel stage returns every successful provider and skips later stages', async () => {
  resetKeyState()
  const ctx = fakeCtx({ RST_TAVILY_KEY_1: 't', RST_FIRECRAWL_KEY_1: 'f' })
  const s = settings({
    fetchStages: [{ providers: ['tavily', 'firecrawl'] }, { providers: ['direct'] }],
    fetchProviderTimeoutMs: 5000,
  })
  await withFetchMock(async (url) => {
    if (url.includes('tavily.com/extract')) return { results: [{ url, title: 'T', raw_content: `Tavily ${LONG}` }] }
    if (url.includes('firecrawl.dev')) return { success: true, data: { markdown: `Firecrawl ${LONG}`, metadata: { title: 'F', sourceURL: 'https://f.test' } } }
    throw new Error('later stage should not run')
  }, async () => {
    const result = await extractUrl('https://x.test', { ctx, settings: s, signal: new AbortController().signal, maxChars: 20000 })
    assert.equal(result.ok, true)
    assert.equal(result.results.length, 2)
    assert.match(result.text, /provider: tavily/)
    assert.match(result.text, /provider: firecrawl/)
    assert.match(result.text, /Tavily/)
    assert.match(result.text, /Firecrawl/)
  })
})

test('formatExtractResults splits the per-URL budget across providers', () => {
  const formatted = formatExtractResults([
    { provider: 'a', value: { content: 'x'.repeat(1000), fresh: true, provisional: false } },
    { provider: 'b', value: { content: 'y'.repeat(1000), fresh: true, provisional: false } },
  ], { maxTotalChars: 1000, maxPerProvider: 1000 })
  assert.equal(formatted.perProviderLimit, 500)
  assert.equal(formatted.truncated, true)
  assert.match(formatted.text, /providers=a, b/)
})

test('web_extract tool: plain definition, executes local URL, reports provider', async () => {
  const { srv, base } = await server()
  try {
    let registered
    const ctx = { tools: { register: (tool) => { registered = tool; return () => {} } } }
    const s = settings({ fetchStages: [{ providers: ['direct'] }], fetchProviderTimeoutMs: 5000 })
    registerWebExtractTool(ctx, () => s)
    assert.equal(registered.name, 'web_extract')
    assert.equal(registered.parameters.type, 'object')
    assert.deepEqual(registered.parameters.required, ['urls'])
    const out = await registered.execute({ urls: [`${base}/plain`], max_chars: 5000 }, { signal: new AbortController().signal })
    assert.match(out.text, /smart-extract providers=direct/)
    assert.match(out.text, /Hello/)
    await assert.rejects(() => registered.execute({ urls: [] }, { signal: undefined }), /at least one non-empty URL/)
  } finally {
    srv.close()
  }
})

test('archive provider maps Wayback snapshots as provisional', async () => {
  await withFetchMock(async (url) => {
    if (url.includes('wayback/available')) return { archived_snapshots: { closest: { available: true, url: 'https://web.archive.test/copy', timestamp: '20260101' } } }
    if (url.includes('web.archive.test')) return `<html><head><title>Snap</title></head><body><p>${LONG}</p></body></html>`
    return {}
  }, async () => {
    const out = await fetchArchive({ url: 'https://x.test' }, rt(settings()))
    assert.equal(out.provisional, true)
    assert.equal(out.fresh, false)
    assert.equal(out.extra.snapshot, '20260101')
  })
})
