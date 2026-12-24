/**
 * Firecrawl Scrape — POST https://api.firecrawl.dev/v2/scrape
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { acceptPage } from './normalize.js'

const ENDPOINT = 'https://api.firecrawl.dev/v2/scrape'

export async function fetchFirecrawl(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('firecrawl', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Firecrawl API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Firecrawl',
      signal: rt.signal,
      timeoutMs: rt.settings.firecrawlTimeoutMs,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ url, formats: ['markdown'] }),
    })
    if (data?.success === false) {
      const text = str(data?.error, 200)
      const low = text.toLowerCase()
      const code = /(quota|limit|credit|insufficient|payment)/.test(low)
        ? 'quota_exceeded'
        : /(auth|key|unauthorized)/.test(low)
          ? 'auth_error'
          : 'vendor_error'
      throw new ProviderError(code, `Firecrawl error: ${text || 'unknown'}`)
    }
    const page = data?.data ?? {}
    const meta = page.metadata ?? {}
    return acceptPage(
      {
        url: meta.sourceURL || url,
        title: meta.title ?? '',
        content: page.markdown ?? page.content ?? '',
        status: 200,
      },
      { provider: 'firecrawl', fresh: true },
    )
  })
}
