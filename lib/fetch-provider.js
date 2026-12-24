/**
 * `smart-extract` — the ctx.web fetch provider (DSH's `web_fetch` tool calls it).
 * Runs the configured ordered fetch stage pipeline and maps the combined
 * result to the DSH WebFetchResult shape.
 */

import { extractUrl } from './extract.js'
import { ProviderError } from './errors.js'

export function createFetchProvider({ ctx, settings }) {
  return {
    id: 'smart-extract',
    title: 'Smart Extract',
    description: {
      en: 'Ordered, parallel-capable extraction pipeline over Keenable, AnySearch, Firecrawl, Tavily, ZenRows, ScrapingAnt, Linkup, Exa, Outcrawl, Scrapfly, ScraperAPI, Jina, You.com, then direct HTTP, Chrome CDP and archives. Configure stages and keys in Plugins → Installed → Research tetralogy.',
    },
    available() {
      return true
    },
    async fetch(request, signal) {
      const s = settings()
      const url = String(request?.url ?? '')
      const result = await extractUrl(url, {
        ctx,
        settings: s,
        signal,
        maxChars: s.maxProviderContentChars,
      })
      if (!result.ok) {
        throw new ProviderError('vendor_error', result.error, { retryable: false })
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
