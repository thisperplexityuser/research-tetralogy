/**
 * ScraperAPI — GET https://api.scraperapi.com/?api_key=...&url=...&render=true
 */

import { ProviderError } from '../../errors.js'
import { requestText, str } from '../common.js'
import { htmlToText, extractTitle, looksLikeHtml } from '../../html.js'
import { acceptPage } from './normalize.js'

const ENDPOINT = 'https://api.scraperapi.com/'

export async function fetchScraperApi(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('scraperapi', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'ScraperAPI key is not configured')
    const params = new URLSearchParams({
      api_key: key.value,
      url,
      render: 'true',
    })
    const res = await requestText(`${ENDPOINT}?${params}`, {
      method: 'GET',
      label: 'ScraperAPI',
      signal: rt.signal,
      headers: { accept: 'text/html, text/plain' },
      maxBytes: 4_000_000,
    })
    const isHtml = looksLikeHtml(res.headers.get('content-type') ?? '', res.text)
    const content = isHtml ? htmlToText(res.text) : res.text.trim()
    return acceptPage(
      { url, title: isHtml ? extractTitle(res.text) : '', content, status: 200 },
      { provider: 'scraperapi', fresh: true },
    )
  })
}
