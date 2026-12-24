/**
 * Exa Search — POST https://api.exa.ai/search
 */

import { ProviderError } from '../../errors.js'
import { requestJson, normalizeSources, dedupeSources, str } from '../common.js'

const ENDPOINT = 'https://api.exa.ai/search'

export async function searchExa(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('exa', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Exa API key is not configured')
    const limit = Math.min(Math.max(1, Number(request?.maxResults) || 5), 20)
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Exa',
      signal: rt.signal,
      headers: {
        'x-api-key': key.value,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        query,
        type: 'auto',
        numResults: limit,
        contents: { highlights: { highlightsPerUrl: 1 } },
      }),
    })
    const results = Array.isArray(data?.results) ? data.results : []
    const sources = normalizeSources(results.map((r) => ({
      url: r.url,
      title: r.title,
      snippet: Array.isArray(r.highlights) ? r.highlights.find((h) => String(h ?? '').trim()) : undefined,
      summary: r.summary ?? r.text ?? undefined,
      publishedAt: r.publishedDate,
    })))
    return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
  })
}
