/**
 * AnySearch — POST https://api.anysearch.com/v1/search
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://api.anysearch.com/v1/search'

export async function searchAnySearch(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('anysearch', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'AnySearch API key is not configured')
    const limit = Math.min(Math.max(1, Number(request?.maxResults) || 10), 20)
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'AnySearch',
      signal: rt.signal,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ query, max_results: limit }),
    })
    if (data?.code !== undefined && Number(data.code) !== 0) {
      const text = str(data?.message ?? data?.error_code ?? data, 200).toLowerCase()
      const code = /(quota|limit|credit|insufficient|daily)/.test(text) ? 'quota_exceeded' : 'vendor_error'
      throw new ProviderError(code, `AnySearch error: ${str(data?.message ?? data?.error_code ?? 'unknown', 200)}`)
    }
    const results = Array.isArray(data?.data?.results) ? data.data.results : []
    const sources = normalizeSources(results.map((r) => ({
      url: r.url,
      title: r.title,
      snippet: r.snippet ?? r.content ?? r.description,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
