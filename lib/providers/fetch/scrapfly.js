/**
 * Scrapfly Scrape — POST https://api.scrapfly.io/scrape?key=...
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { htmlToText, extractTitle, looksLikeHtml } from '../../html.js'
import { acceptPage } from './normalize.js'

const ENDPOINT = 'https://api.scrapfly.io/scrape'

export async function fetchScrapfly(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('scrapfly', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Scrapfly API key is not configured')
    const params = new URLSearchParams({ key: key.value })
    const { data } = await requestJson(`${ENDPOINT}?${params}`, {
      method: 'POST',
      label: 'Scrapfly',
      signal: rt.signal,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ url, render_js: true, asp: true }),
    })
    if (data?.error) {
      throw new ProviderError('vendor_error', `Scrapfly error: ${str(data.error?.message ?? data.error, 200)}`)
    }
    const result = data?.result ?? data ?? {}
    const raw = String(result.content ?? data?.content ?? '')
    const isHtml = looksLikeHtml(result.content_type ?? '', raw)
    const content = isHtml ? htmlToText(raw) : raw.trim()
    return acceptPage(
      {
        url: result.url ?? url,
        title: isHtml ? extractTitle(raw) : (result.title ?? ''),
        content,
        status: Number(data?.status_code ?? 200) || 200,
      },
      { provider: 'scrapfly', fresh: true },
    )
  })
}
