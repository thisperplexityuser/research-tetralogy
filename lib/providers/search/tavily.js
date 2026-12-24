/**
 * Tavily Search — POST https://api.tavily.com/search
 */

import { tavilySearch } from '../../tavily.js'
import { ProviderError } from '../../errors.js'
import { str } from '../common.js'

export async function searchTavily(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  return rt.withKeys('tavily', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Tavily API key is not configured')
    const out = await tavilySearch({
      query,
      maxResults: request?.maxResults,
      apiKey: key.value,
      signal: rt.signal,
      timeoutMs: rt.timeoutMs,
    })
    return { sources: out.sources, ...(out.content ? { content: out.content } : {}), truncated: Boolean(out.truncated) }
  })
}
