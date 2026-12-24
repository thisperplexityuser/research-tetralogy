/**
 * ScrapingAnt — GET https://api.scrapingant.com/v2/general
 */

import { ProviderError } from '../../errors.js'
import { requestText, str } from '../common.js'
import { htmlToText, extractTitle, looksLikeHtml } from '../../html.js'
import { acceptPage } from './normalize.js'

const ENDPOINT = 'https://api.scrapingant.com/v2/general'

export async function fetchScrapingAnt(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('scrapingant', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'ScrapingAnt API key is not configured')
    const params = new URLSearchParams({
      url,
      'x-api-key': key.value,
      browser: 'true',
    })
    const res = await requestText(`${ENDPOINT}?${params}`, {
      method: 'GET',
      label: 'ScrapingAnt',
      signal: rt.signal,
      headers: { accept: 'text/html, text/plain' },
      maxBytes: 4_000_000,
    })
    const isHtml = looksLikeHtml(res.headers.get('content-type') ?? '', res.text)
    const content = isHtml ? htmlToText(res.text) : res.text.trim()
    return acceptPage(
      { url, title: isHtml ? extractTitle(res.text) : '', content, status: 200 },
      { provider: 'scrapingant', fresh: true },
    )
  })
}
