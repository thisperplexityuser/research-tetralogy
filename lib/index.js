/**
 * research-tetralogy — DeepSeek Harness plugin.
 *
 * Registers:
 *   - ctx.web search provider `tavily`        (DSH's web_search tool)
 *   - ctx.web fetch provider  `smart-extract` (DSH's web_fetch tool)
 *   - tool `web_extract`                       (multi-URL, five layers, 240 s)
 *
 * API keys are ordinary plugin settings (live, write-only secret fields) so
 * they can be typed on the plugin's own row page in the Plugins page.
 */

import z from '@deepseek-ai/schemastery'
import { createSearchProvider } from './search-provider.js'
import { createFetchProvider } from './fetch-provider.js'
import { registerWebExtractTool } from './tool.js'

export const name = 'research-tetralogy'
export const inject = ['web', 'tools']

function secret() {
  return z.string().role('secret').volatile()
}

export const Config = z.object({
  tavilyApiKey: secret(),
  exaApiKey: secret(),
  firecrawlApiKey: secret(),
  cdpUrl: z.string().default('http://127.0.0.1:9222').volatile(),
  fetcherTimeoutMs: z.number().default(25000).volatile(),
  tavilyExtractTimeoutMs: z.number().default(45000).volatile(),
  chromeTimeoutMs: z.number().default(30000).volatile(),
  firecrawlTimeoutMs: z.number().default(60000).volatile(),
  archiveTimeoutMs: z.number().default(8000).volatile(),
  searchTimeoutMs: z.number().default(30000).volatile(),
  maxContentChars: z.number().default(100000).volatile(),
  maxProviderContentChars: z.number().default(100000).volatile(),
})

/** Read a Volatile config reference (or a plain value in tests). */
function val(ref, fallback) {
  let v
  if (ref && typeof ref.get === 'function') v = ref.get()
  else v = ref
  return v === undefined || v === null ? fallback : v
}

/** Build the live settings snapshot read by the providers on every call. */
function snapshotOf(config) {
  const c = config ?? {}
  return {
    tavilyApiKey: String(val(c.tavilyApiKey, '')).trim(),
    exaApiKey: String(val(c.exaApiKey, '')).trim(),
    firecrawlApiKey: String(val(c.firecrawlApiKey, '')).trim(),
    cdpUrl: String(val(c.cdpUrl, 'http://127.0.0.1:9222')),
    fetcherTimeoutMs: Number(val(c.fetcherTimeoutMs, 25000)),
    tavilyExtractTimeoutMs: Number(val(c.tavilyExtractTimeoutMs, 45000)),
    chromeTimeoutMs: Number(val(c.chromeTimeoutMs, 30000)),
    firecrawlTimeoutMs: Number(val(c.firecrawlTimeoutMs, 60000)),
    archiveTimeoutMs: Number(val(c.archiveTimeoutMs, 8000)),
    searchTimeoutMs: Number(val(c.searchTimeoutMs, 30000)),
    maxContentChars: Number(val(c.maxContentChars, 100000)),
    maxProviderContentChars: Number(val(c.maxProviderContentChars, 100000)),
  }
}

export function apply(ctx, config) {
  const settings = () => snapshotOf(config)

  ctx.web.registerSearchProvider(createSearchProvider(settings))
  ctx.web.registerFetchProvider(createFetchProvider(settings))
  registerWebExtractTool(ctx, settings)

  console.log('[research-tetralogy] loaded: search=tavily fetch=smart-extract tool=web_extract')
}
