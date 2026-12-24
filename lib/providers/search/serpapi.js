/**
 * SerpApi Google results — GET https://serpapi.com/search.json
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://serpapi.com/search.json'

export async function searchSerpapi(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('serpapi', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'SerpApi key is not configured')
    const limit = Math.min(Math.max(1, Number(request?.maxResults) || 10), 20)
    const params = new URLSearchParams({
      engine: 'google',
      q: query,
      num: String(limit),
      api_key: key.value,
    })
    const { data } = await requestJson(`${ENDPOINT}?${params}`, {
      method: 'GET',
      label: 'SerpApi',
      signal: rt.signal,
      headers: { accept: 'application/json' },
    })
    if (data?.error) {
      const text = str(data.error, 200).toLowerCase()
      const code = /(quota|limit|credit|plan|run out)/.test(text) ? 'quota_exceeded' : 'vendor_error'
      throw new ProviderError(code, `SerpApi error: ${str(data.error, 200)}`)
    }
    const results = Array.isArray(data?.organic_results) ? data.organic_results : []
    const sources = normalizeSources(results.map((r) => ({
      url: r.link,
      title: r.title,
      snippet: r.snippet,
      publishedAt: r.date,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
