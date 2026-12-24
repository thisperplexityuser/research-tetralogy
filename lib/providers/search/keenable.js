/**
 * Keenable Search (REST, X-API-Key) — POST https://api.keenable.ai/v1/search
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://api.keenable.ai/v1/search'

export async function searchKeenable(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('keenable', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Keenable API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Keenable',
      signal: rt.signal,
      headers: {
        'x-api-key': key.value,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ query, mode: 'realtime' }),
    })
    const results = Array.isArray(data?.results) ? data.results : []
    const sources = normalizeSources(results.map((r) => ({
      url: r.url,
      title: r.title,
      snippet: r.snippet ?? r.description,
      publishedAt: r.published_at,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
