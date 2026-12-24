/**
 * You.com Search — GET https://ydc-index.io/v1/search (X-API-Key)
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://ydc-index.io/v1/search'

export async function searchYoucom(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('youcom', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'You.com API key is not configured')
    const limit = Math.min(Math.max(1, Number(request?.maxResults) || 10), 20)
    const params = new URLSearchParams({ query, count: String(limit) })
    const { data } = await requestJson(`${ENDPOINT}?${params}`, {
      method: 'GET',
      label: 'You.com',
      signal: rt.signal,
      headers: {
        'X-API-Key': key.value,
        accept: 'application/json',
      },
    })
    const hits = Array.isArray(data?.results?.web)
      ? data.results.web
      : Array.isArray(data?.results)
        ? data.results
        : []
    const sources = normalizeSources(hits.map((r) => ({
      url: r.url,
      title: r.title,
      snippet: Array.isArray(r.snippets) ? r.snippets.filter(Boolean).join(' ') : r.description,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
