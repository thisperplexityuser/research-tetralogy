/**
 * Firecrawl Search — POST https://api.firecrawl.dev/v2/search
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://api.firecrawl.dev/v2/search'

export async function searchFirecrawl(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('firecrawl', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Firecrawl API key is not configured')
    const limit = Math.min(Math.max(1, Number(request?.maxResults) || 5), 10)
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Firecrawl',
      signal: rt.signal,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ query, limit }),
    })
    if (data?.success === false) {
      throw new ProviderError('vendor_error', `Firecrawl error: ${str(data?.error, 200)}`)
    }
    const hits = Array.isArray(data?.data?.web)
      ? data.data.web
      : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.web)
          ? data.web
          : []
    const sources = normalizeSources(hits.map((r) => ({
      url: r.url,
      title: r.title,
      snippet: r.description ?? r.snippet,
      publishedAt: r.publishedAt ?? r.published_at,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
