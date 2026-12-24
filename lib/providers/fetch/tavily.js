/**
 * Tavily Extract — POST https://api.tavily.com/extract
 */

import { tavilyExtract } from '../../tavily.js'
import { ProviderError } from '../../errors.js'
import { str } from '../common.js'
import { acceptPage } from './normalize.js'

export async function fetchTavily(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('tavily', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Tavily API key is not configured')
    const page = await tavilyExtract({
      url,
      apiKey: key.value,
      signal: rt.signal,
      timeoutMs: rt.settings.tavilyExtractTimeoutMs,
    })
    return acceptPage(
      { url: page.url ?? url, title: page.title, content: page.content, status: 200 },
      { provider: 'tavily', fresh: true },
    )
  })
}
