/**
 * Keenable Fetch — POST https://api.keenable.ai/v1/fetch
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { acceptPage } from './normalize.js'

const ENDPOINT = 'https://api.keenable.ai/v1/fetch'

export async function fetchKeenable(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('keenable', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Keenable API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Keenable',
      signal: rt.signal,
      headers: {
        'x-api-key': key.value,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ urls: [url], retrieval: { max_age_hours: 0 } }),
    })
    const page = Array.isArray(data?.results) ? data.results[0] : null
    if (!page) throw new ProviderError('empty', 'Keenable returned no result for this URL')
    if (page.error) {
      const errText = str(page.error.message ?? page.error.code ?? 'unknown', 200)
      const low = errText.toLowerCase()
      const code = /(credit|quota|limit|insufficient|payment)/.test(low)
        ? 'quota_exceeded'
        : /(auth|key|unauthorized|forbidden)/.test(low)
          ? 'auth_error'
          : /(fetch|block|denied|unavailable|timeout)/.test(low)
            ? 'blocked'
            : 'vendor_error'
      throw new ProviderError(code, `Keenable fetch error: ${errText}`)
    }
    return acceptPage(
      { url: page.url ?? url, title: page.title, content: page.content, status: 200 },
      { provider: 'keenable', fresh: true },
    )
  })
}
