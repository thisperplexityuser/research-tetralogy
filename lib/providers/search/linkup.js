/**
 * Linkup Search — POST https://api.linkup.so/v1/search
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://api.linkup.so/v1/search'

export async function searchLinkup(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('linkup', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Linkup API key is not configured')
    const limit = Math.min(Math.max(1, Number(request?.maxResults) || 10), 20)
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Linkup',
      signal: rt.signal,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        q: query,
        depth: 'fast',
        outputType: 'searchResults',
        maxResults: limit,
      }),
    })
    const results = Array.isArray(data?.results) ? data.results : []
    const sources = normalizeSources(results.map((r) => ({
      url: r.url,
      title: r.name ?? r.title,
      snippet: r.content ?? r.snippet,
      publishedAt: r.publishedAt ?? r.published_date,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
