/**
 * AnySearch Extract — POST https://api.anysearch.com/v1/extract
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { acceptPage } from './normalize.js'

const ENDPOINT = 'https://api.anysearch.com/v1/extract'

export async function fetchAnySearch(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('anysearch', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'AnySearch API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'AnySearch',
      signal: rt.signal,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ url }),
    })
    if (data?.code !== undefined && Number(data.code) !== 0) {
      const errText = str(data?.error_code ?? data?.message ?? 'unknown', 200)
      const low = errText.toLowerCase()
      const code = /(quota|limit|credit|daily|exhaust)/.test(low)
        ? 'quota_exceeded'
        : /(auth|key|unauthorized)/.test(low)
          ? 'auth_error'
          : 'vendor_error'
      throw new ProviderError(code, `AnySearch extract error: ${errText}`)
    }
    const page = data?.data ?? {}
    return acceptPage(
      { url: page.url ?? url, title: page.title, content: page.content, status: 200 },
      { provider: 'anysearch', fresh: true },
    )
  })
}
