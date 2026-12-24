/**
 * Headless Chrome over CDP — keyless browser layer.
 */

import { ProviderError } from '../../errors.js'
import { chromeFetch } from '../../cdp.js'
import { contentVerdict } from '../../gate.js'
import { acceptPage } from './normalize.js'

export async function fetchChrome(request, rt) {
  const url = String(request?.url ?? '').trim()
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  let page
  try {
    page = await chromeFetch(url, {
      cdpUrl: rt.settings.cdpUrl,
      timeoutMs: rt.settings.chromeTimeoutMs,
      signal: rt.signal,
    })
  } catch (err) {
    if (rt.signal?.aborted) throw rt.signal.reason ?? err
    throw new ProviderError('vendor_error', `chrome error: ${String(err?.message ?? err).slice(0, 160)}`)
  }
  const [kind, reason] = contentVerdict(page.status, page.text)
  if (kind !== 'ok') {
    throw new ProviderError(kind === 'empty' ? 'empty' : 'blocked', `chrome: ${reason}`, { status: page.status })
  }
  return acceptPage(
    { url: page.url || url, title: page.title, content: page.text, status: page.status ?? 200 },
    { provider: 'chrome', fresh: true },
  )
}
