// Unit tests — run with `node --test test/unit.mjs` (Node >= 22, no deps).
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { contentVerdict, classifyVendorError } from '../lib/gate.js'
import { htmlToText, extractTitle, decodeEntities } from '../lib/html.js'
import { extractUrl } from '../lib/extract.js'
import { tavilySearch, tavilyExtract } from '../lib/tavily.js'
import { createFetchProvider } from '../lib/fetch-provider.js'

const LONG = 'This is a plain readable paragraph with more than fifty characters of useful text. '

function server() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      if (req.url === '/plain') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(`<html><head><title>Plain Page</title></head><body><h1>Hello</h1><p>${LONG}${LONG}</p></body></html>`)
      } else if (req.url === '/blocked') {
        res.writeHead(403, { 'content-type': 'text/html' })
        res.end(`<html><head><title>Just a moment...</title></head><body><p>Checking your browser before accessing. ${LONG}</p></body></html>`)
      } else if (req.url === '/shell') {
        const script = '<script>' + 'var padding = 0;'.repeat(400) + '</script>'
        res.writeHead(200, { 'content-type': 'text/html' })
        res.end(`<html><head><title>App</title>${script}</head><body><div id="root">Loading</div></body></html>`)
      } else if (req.url === '/text') {
        res.writeHead(200, { 'content-type': 'text/plain' })
        res.end(LONG + LONG)
      } else {
        res.writeHead(404, { 'content-type': 'text/html' })
        res.end('<h1>not found</h1>')
      }
    })
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }))
  })
}

test('gate: verdicts', () => {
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

test('tavily search: request shape and mapping', async () => {
  const original = globalThis.fetch
  let seen = null
  globalThis.fetch = async (url, init) => {
    seen = { url: String(url), init }
    return new Response(JSON.stringify({
      answer: 'A short answer',
      results: [{ url: 'https://example.com/a', title: 'A', content: 'alpha content', published_date: '2026-01-02T03:04:05Z' }],
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    const out = await tavilySearch({ query: 'hello', maxResults: 3, apiKey: 'k-123', timeoutMs: 5000 })
    assert.equal(seen.url, 'https://api.tavily.com/search')
    assert.equal(seen.init.headers.Authorization, 'Bearer k-123')
    const body = JSON.parse(seen.init.body)
    assert.equal(body.query, 'hello')
    assert.equal(body.max_results, 3)
    assert.equal(out.content, 'A short answer')
    assert.equal(out.sources.length, 1)
    assert.equal(out.sources[0].url, 'https://example.com/a')
    assert.equal(out.sources[0].snippet, 'alpha content')
    assert.equal(out.sources[0].publishedAt, '2026-01-02T03:04:05.000Z')
    assert.equal(out.truncated, false)
  } finally {
    globalThis.fetch = original
  }
})

test('tavily extract: failure text surfaces', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [], failed_results: [{ url: 'https://x.test', error: 'blocked by site' }] }), { status: 200 })
  try {
    await assert.rejects(() => tavilyExtract({ url: 'https://x.test', apiKey: 'k', timeoutMs: 5000 }), /blocked by site/)
  } finally {
    globalThis.fetch = original
  }
})

test('extract chain: plain page served by layer 1', async () => {
  const { srv, base } = await server()
  try {
    const r = await extractUrl(`${base}/plain`, {})
    assert.equal(r.ok, true)
    assert.equal(r.layer, 'http-fetcher')
    assert.equal(r.fresh, true)
    assert.match(r.text, /^\[smart-extract layer=http-fetcher \| freshness=live\]/)
    assert.match(r.content, /Hello/)
    assert.equal(r.provisional, false)
    assert.equal(r.attempts.length, 1)
  } finally {
    srv.close()
  }
})

test('extract chain: plain text content-type passes', async () => {
  const { srv, base } = await server()
  try {
    const r = await extractUrl(`${base}/text`, {})
    assert.equal(r.ok, true)
    assert.equal(r.layer, 'http-fetcher')
    assert.match(r.content, /plain readable paragraph/)
  } finally {
    srv.close()
  }
})

test('extract chain: blocked page escalates through tavily to archive', async () => {
  const { srv, base } = await server()
  try {
    const r = await extractUrl(`${base}/blocked`, {
      keys: { tavily: '', exa: '', firecrawl: '' },
      cdpUrl: 'http://127.0.0.1:9', // closed port: fail fast
      chromeTimeoutMs: 400,
      archiveTimeoutMs: 250,
    })
    assert.equal(r.ok, false)
    const stages = r.attempts.map((a) => a.stage)
    assert.equal(stages[0], 'http-fetcher')
    assert.equal(stages[1], 'tavily')
    assert.ok(stages.includes('chrome-cdp'))
    assert.ok(stages.includes('exa'))
    assert.ok(stages.includes('firecrawl'))
    assert.equal(stages[stages.length - 1], 'archive')
    assert.match(r.error, /All extraction stages failed/)
    assert.match(r.error, /http-fetcher=challenge_marker/)
    assert.match(r.error, /tavily=missing_key/)
  } finally {
    srv.close()
  }
})

test('extract chain: JS shell skips tavily and tries Chrome first', async () => {
  const { srv, base } = await server()
  try {
    const r = await extractUrl(`${base}/shell`, {
      keys: { tavily: 'should-not-be-used', exa: '', firecrawl: '' },
      cdpUrl: 'http://127.0.0.1:9',
      chromeTimeoutMs: 400,
      archiveTimeoutMs: 250,
    })
    assert.equal(r.ok, false)
    const stages = r.attempts.map((a) => a.stage)
    assert.equal(stages[0], 'http-fetcher')
    assert.equal(stages[1], 'chrome-cdp')
    assert.ok(!stages.includes('tavily'), 'tavily must be skipped for JS shells')
    assert.match(r.attempts[0].reason, /short_text|js_shell_heuristic/)
  } finally {
    srv.close()
  }
})

test('fetch provider maps to DSH WebFetchResult', async () => {
  const { srv, base } = await server()
  const settings = {
    tavilyApiKey: '', exaApiKey: '', firecrawlApiKey: '',
    cdpUrl: 'http://127.0.0.1:9', chromeTimeoutMs: 400, archiveTimeoutMs: 250,
    maxProviderContentChars: 50_000,
  }
  try {
    const provider = createFetchProvider(() => settings)
    assert.equal(provider.id, 'smart-extract')
    assert.equal(provider.available(), true)
    const out = await provider.fetch({ url: `${base}/plain` })
    assert.equal(out.statusCode, 200)
    assert.equal(out.body.kind, 'text')
    assert.equal(out.truncated, false)
    assert.match(out.body.content, /smart-extract layer=http-fetcher/)
    assert.equal(out.url, `${base}/plain`)
  } finally {
    srv.close()
  }
})
