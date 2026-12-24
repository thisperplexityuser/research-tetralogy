/**
 * Plugin configuration schema and the live settings snapshot.
 */

import z from '@deepseek-ai/schemastery'
import { DEFAULT_SEARCH_STAGES, DEFAULT_FETCH_STAGES, cloneStages } from './catalog.js'

function secret() {
  return z.string().role('secret').volatile()
}

const stageSchema = z.object({
  providers: z.array(z.string()).default([]),
})

function stageList(defaults) {
  return z.array(stageSchema).default(cloneStages(defaults))
}

export const Config = z.object({
  /* ordered pipelines — ordinary config, not secret */
  searchStages: stageList(DEFAULT_SEARCH_STAGES),
  fetchStages: stageList(DEFAULT_FETCH_STAGES),

  /* legacy inline keys, kept for backward compatibility and as fallback only */
  tavilyApiKey: secret(),
  exaApiKey: secret(),
  firecrawlApiKey: secret(),

  /* browser / tooling */
  cdpUrl: z.string().default('http://127.0.0.1:9222').volatile(),

  /* existing timeouts (ms) */
  fetcherTimeoutMs: z.number().default(25_000).volatile(),
  tavilyExtractTimeoutMs: z.number().default(45_000).volatile(),
  chromeTimeoutMs: z.number().default(30_000).volatile(),
  firecrawlTimeoutMs: z.number().default(60_000).volatile(),
  archiveTimeoutMs: z.number().default(8_000).volatile(),
  searchTimeoutMs: z.number().default(30_000).volatile(),

  /* pipeline timeouts (ms) and sizes */
  searchProviderTimeoutMs: z.number().default(25_000).volatile(),
  fetchProviderTimeoutMs: z.number().default(45_000).volatile(),
  maxContentChars: z.number().default(100_000).volatile(),
  maxProviderContentChars: z.number().default(100_000).volatile(),
  maxResultsPerProvider: z.number().default(10).volatile(),

  /* key rotation */
  keyCooldownMs: z.number().default(24 * 60 * 60 * 1000).volatile(),
  keyErrorCooldownMs: z.number().default(60 * 1000).volatile(),
})

/** Read a Volatile config reference (or a plain value in tests). */
export function val(ref, fallback) {
  let v
  if (ref && typeof ref.get === 'function') v = ref.get()
  else v = ref
  return v === undefined || v === null ? fallback : v
}

function num(ref, fallback) {
  const n = Number(val(ref, fallback))
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function stages(ref, defaults) {
  const v = val(ref, undefined)
  if (!Array.isArray(v)) return cloneStages(defaults)
  return v
}

/** Build the live settings snapshot read by providers on every call. */
export function snapshotOf(config) {
  const c = config ?? {}
  return {
    searchStages: stages(c.searchStages, DEFAULT_SEARCH_STAGES),
    fetchStages: stages(c.fetchStages, DEFAULT_FETCH_STAGES),
    tavilyApiKey: String(val(c.tavilyApiKey, '')).trim(),
    exaApiKey: String(val(c.exaApiKey, '')).trim(),
    firecrawlApiKey: String(val(c.firecrawlApiKey, '')).trim(),
    cdpUrl: String(val(c.cdpUrl, 'http://127.0.0.1:9222')),
    fetcherTimeoutMs: num(c.fetcherTimeoutMs, 25_000),
    tavilyExtractTimeoutMs: num(c.tavilyExtractTimeoutMs, 45_000),
    chromeTimeoutMs: num(c.chromeTimeoutMs, 30_000),
    firecrawlTimeoutMs: num(c.firecrawlTimeoutMs, 60_000),
    archiveTimeoutMs: num(c.archiveTimeoutMs, 8_000),
    searchTimeoutMs: num(c.searchTimeoutMs, 30_000),
    searchProviderTimeoutMs: num(c.searchProviderTimeoutMs, 25_000),
    fetchProviderTimeoutMs: num(c.fetchProviderTimeoutMs, 45_000),
    maxContentChars: num(c.maxContentChars, 100_000),
    maxProviderContentChars: num(c.maxProviderContentChars, 100_000),
    maxResultsPerProvider: Math.trunc(num(c.maxResultsPerProvider, 10)),
    keyCooldownMs: num(c.keyCooldownMs, 24 * 60 * 60 * 1000),
    keyErrorCooldownMs: num(c.keyErrorCooldownMs, 60 * 1000),
  }
}
