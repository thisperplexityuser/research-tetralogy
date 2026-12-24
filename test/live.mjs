// Optional live smoke test — NOT part of `npm test` and not run automatically.
//
//   node test/live.mjs
//   node test/live.mjs --providers keenable,tavily,firecrawl
//   LIVE_INCLUDE_KEYLESS=1 node test/live.mjs
//
// It reads the DSH credential store ($DSH_HOME/.credentials.yaml), picks the
// RST_*_KEY_n references that are already configured, calls one search and/or
// one fetch per provider against example.com / a short query, and prints only
// provider, latency, result count and a sanitized error reason. It never
// prints an API key.

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { PROVIDERS, DEFAULT_SEARCH_STAGES, DEFAULT_FETCH_STAGES } from '../lib/catalog.js'
import { snapshotOf } from '../lib/config.js'
import { createOperation } from '../lib/operation.js'
import { SEARCH_ADAPTERS } from '../lib/providers/search/index.js'
import { FETCH_ADAPTERS } from '../lib/providers/fetch/index.js'
import { classifyError, shortReason } from '../lib/errors.js'

function readRefs(file) {
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch {
    return {}
  }
  const refs = {}
  let inRefs = false
  for (const line of text.split(/\r?\n/)) {
    if (/^[A-Za-z]/.test(line)) {
      inRefs = /^refs:\s*$/.test(line)
      continue
    }
    if (!inRefs) continue
    const m = /^\s{2,}([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line)
    if (!m) continue
    let value = m[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (value) refs[m[1]] = value
  }
  return refs
}

function sanitizer(refs) {
  const secrets = Object.values(refs).filter((v) => typeof v === 'string' && v.length >= 8)
  return (text) => secrets.reduce((out, secret) => out.split(secret).join('[redacted]'), String(text ?? ''))
}

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : ''
}

const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const storePath = path.join(home, '.credentials.yaml')
const refs = readRefs(storePath)
const clean = sanitizer(refs)
const includeKeyless = process.env.LIVE_INCLUDE_KEYLESS === '1'
const wanted = new Set((argValue('--providers') || '').split(',').map((s) => s.trim()).filter(Boolean))

const ctx = {
  get(name) {
    if (name !== 'credentials') return undefined
    return {
      resolve: async (ref) => (refs[ref] !== undefined ? { value: refs[ref], source: 'live-smoke' } : undefined),
    }
  },
}

const providers = []
for (const [id, meta] of Object.entries(PROVIDERS)) {
  if (wanted.size > 0 && !wanted.has(id)) continue
  if (meta.keyless) {
    if (includeKeyless && (wanted.size === 0 || wanted.has(id))) providers.push(id)
    continue
  }
  if (meta.optionalKey) {
    if (wanted.has(id)) providers.push(id)
    continue
  }
  const hasKey = Object.keys(refs).some((ref) => ref.startsWith(`${meta.keyRef}_`))
  if (hasKey) providers.push(id)
}

if (providers.length === 0) {
  console.log('No configured providers to test. Set API keys in the plugin card or pass --providers and LIVE_INCLUDE_KEYLESS=1.')
  process.exit(0)
}

console.log(`Testing ${providers.length} provider(s); keys are read from the credential store and never printed.`)
let failed = 0

for (const id of providers) {
  const meta = PROVIDERS[id]
  const base = snapshotOf({
    searchStages: [{ providers: [id] }],
    fetchStages: [{ providers: [id] }],
    maxResultsPerProvider: 3,
    searchProviderTimeoutMs: 25_000,
    fetchProviderTimeoutMs: 35_000,
  })
  const op = createOperation(ctx, base)

  for (const section of meta.sections) {
    if (wanted.size === 0 && meta.keyless) continue
    const adapter = section === 'search' ? SEARCH_ADAPTERS[id] : FETCH_ADAPTERS[id]
    if (typeof adapter !== 'function') continue
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('live smoke timeout')), base[section === 'search' ? 'searchProviderTimeoutMs' : 'fetchProviderTimeoutMs'])
    const started = Date.now()
    try {
      const runtime = {
        settings: base,
        signal: controller.signal,
        timeoutMs: base[section === 'search' ? 'searchProviderTimeoutMs' : 'fetchProviderTimeoutMs'],
        withKeys: op.withKeys,
        keysFor: op.keysFor,
      }
      if (section === 'search') {
        const out = await adapter({ query: 'DeepSeek Harness', maxResults: 3 }, runtime)
        console.log(`OK   ${id} search  ${Date.now() - started}ms sources=${out.sources?.length ?? 0}`)
      } else {
        const out = await adapter({ url: 'https://example.com/' }, runtime)
        console.log(`OK   ${id} fetch   ${Date.now() - started}ms chars=${out.content?.length ?? 0}${out.provisional ? ' provisional' : ''}`)
      }
    } catch (err) {
      failed += 1
      console.log(`FAIL ${id} ${section} ${Date.now() - started}ms code=${classifyError(err)} reason=${clean(shortReason(err))}`)
    } finally {
      clearTimeout(timer)
    }
  }
}

process.exit(failed > 0 ? 1 : 0)
