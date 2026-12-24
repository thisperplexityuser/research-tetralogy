/**
 * ZenRows Fetch — GET https://api.zenrows.com/v1/
 * Uses JS rendering and asks for a markdown response.
 */

import { ProviderError } from '../../errors.js'
import { requestText, str } from '../common.js'
import { acceptPage, titleFromMarkdown } from './normalize.js'

const ENDPOINT = 'https://api.zenrows.com/v1/'

export async function fetchZenrows(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('zenrows', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'ZenRows API key is not configured')
    const params = new URLSearchParams({
      apikey: key.value,
      url,
      js_render: 'true',
      response_type: 'markdown',
    })
    const res = await requestText(`${ENDPOINT}?${params}`, {
      method: 'GET',
      label: 'ZenRows',
      signal: rt.signal,
      headers: { accept: 'text/plain, text/markdown, text/html' },
      maxBytes: 4_000_000,
    })
    const content = res.text.trim()
    const finalUrl = res.headers.get('zr-final-url') || url
    return acceptPage(
      { url: finalUrl, title: titleFromMarkdown(content), content, status: 200 },
      { provider: 'zenrows', fresh: true },
    )
  })
}
