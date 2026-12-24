/**
 * Outcrawl Search — POST https://api.outcrawl.ai/v1/search
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://api.outcrawl.ai/v1/search'

export async function searchOutcrawl(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('outcrawl', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Outcrawl API key is not configured')
    const limit = Math.min(Math.max(1, Number(request?.maxResults) || 10), 20)
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Outcrawl',
      signal: rt.signal,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ query, limit }),
    })
    const raw = Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data?.data?.results)
        ? data.data.results
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.hits)
            ? data.hits
            : []
    const sources = normalizeSources(raw.map((r) => ({
      url: r.url ?? r.link,
      title: r.title ?? r.name,
      snippet: r.snippet ?? r.description ?? r.content,
      publishedAt: r.publishedAt ?? r.published_at,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
