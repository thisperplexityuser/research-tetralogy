/**
 * `smart-extract` — the ctx.web fetch provider (DSH's `web_fetch` tool calls it).
 * Runs the five-layer chain from ./extract.js and maps its result to the DSH
 * WebFetchResult shape: { url, statusCode, body: { kind: 'text', content }, truncated }.
 */

import { extractUrl } from './extract.js'

/**
 * @param {() => Record<string, any>} settings - live settings snapshot.
 */
export function createFetchProvider(settings) {
  const keysOf = (s) => ({
    tavily: String(s.tavilyApiKey ?? '').trim(),
    exa: String(s.exaApiKey ?? '').trim(),
    firecrawl: String(s.firecrawlApiKey ?? '').trim(),
  })
  return {
    id: 'smart-extract',
    title: 'Smart Extract',
    description: { en: 'Five-layer extraction: local HTTP -> Tavily -> Chrome CDP -> Chrome/Exa -> Firecrawl -> archive. Keys in research-tetralogy settings.' },
    available() {
      // The local HTTP layer needs no credential, so the provider is always usable.
      return true
    },
    async fetch(request, signal) {
      const s = settings()
      const url = String(request?.url ?? '')
      const result = await extractUrl(url, {
        keys: keysOf(s),
        cdpUrl: s.cdpUrl,
        signal,
        fetcherTimeoutMs: s.fetcherTimeoutMs,
        tavilyExtractTimeoutMs: s.tavilyExtractTimeoutMs,
        chromeTimeoutMs: s.chromeTimeoutMs,
        firecrawlTimeoutMs: s.firecrawlTimeoutMs,
        archiveTimeoutMs: s.archiveTimeoutMs,
        maxContentChars: s.maxProviderContentChars,
      })
      if (!result.ok) {
        const err = new Error(result.error)
        err.code = 'WEB_EXTRACT_FAILED'
        throw err
      }
      return {
        url: result.url || url,
        statusCode: 200,
        body: { kind: 'text', content: result.text },
        truncated: Boolean(result.truncated),
      }
    },
  }
}
