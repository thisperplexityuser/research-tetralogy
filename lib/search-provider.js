/**
 * `smart-search` — the ctx.web search provider (DSH's `web_search` tool calls it).
 * It runs the configured ordered stage pipeline and merges every successful
 * provider in the winning stage into one WebSearchResult.
 */

import { DEFAULT_SEARCH_STAGES } from './catalog.js'
import { normalizeStages, runStages, attemptsSummary } from './pipeline.js'
import { createOperation } from './operation.js'
import { SEARCH_ADAPTERS } from './providers/search/index.js'
import { mergeSearchResults, str } from './providers/common.js'
import { ProviderError } from './errors.js'

export function createSearchProvider({ ctx, settings }) {
  return {
    id: 'smart-search',
    title: 'Smart Search',
    description: {
      en: 'Ordered stage pipeline over Keenable, AnySearch, Tavily, Exa, Firecrawl, Linkup, Outcrawl, You.com, SerpApi and keyless engines. Configure stages and keys in Plugins → Installed → Research tetralogy.',
    },
    available() {
      return true
    },
    async search(request, signal) {
      const s = settings()
      const stages = normalizeStages(s.searchStages, 'search', DEFAULT_SEARCH_STAGES)
      if (stages.length === 0) {
        throw new ProviderError('unsupported', 'No search stages are enabled in the research-tetralogy settings.')
      }
      const op = createOperation(ctx, s)
      const maxResults = Math.min(Math.max(1, Number(request?.maxResults) || s.maxResultsPerProvider), 20)
      const query = str(request?.query)
      if (!query) throw new ProviderError('bad_request', 'search query is empty')

      const outcome = await runStages({
        stages,
        adapters: SEARCH_ADAPTERS,
        request: { query, maxResults },
        runtime: {
          ctx,
          settings: s,
          timeoutMs: s.searchProviderTimeoutMs,
          withKeys: op.withKeys,
          keysFor: op.keysFor,
        },
        timeoutMs: s.searchProviderTimeoutMs,
        signal,
      })

      if (!outcome.ok) {
        throw new ProviderError(
          'vendor_error',
          `All search providers failed: ${attemptsSummary(outcome.attempts)}`,
        )
      }

      const merged = mergeSearchResults(outcome.results)
      const providerLine = `[smart-search providers: ${outcome.results.map((r) => r.provider).join(', ')}]`
      merged.content = [merged.content, providerLine].filter(Boolean).join('\n\n')
      return merged
    },
  }
}
