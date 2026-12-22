/**
 * `tavily` — the ctx.web search provider (DSH's `web_search` tool calls it).
 */

import { tavilySearch } from './tavily.js'

/**
 * @param {() => Record<string, any>} settings - live settings snapshot.
 */
export function createSearchProvider(settings) {
  return {
    id: 'tavily',
    title: 'Tavily',
    description: { en: 'Tavily web search. Configure the API key in the research-tetralogy plugin settings.' },
    available() {
      return Boolean(String(settings().tavilyApiKey ?? '').trim())
    },
    async search(request, signal) {
      const s = settings()
      const key = String(s.tavilyApiKey ?? '').trim()
      if (!key) throw new Error('Tavily API key is not configured (research-tetralogy plugin settings)')
      return await tavilySearch({
        query: request?.query ?? '',
        maxResults: request?.maxResults,
        apiKey: key,
        signal,
        timeoutMs: s.searchTimeoutMs ?? 30_000,
      })
    },
  }
}
