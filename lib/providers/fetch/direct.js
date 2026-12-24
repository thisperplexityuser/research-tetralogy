/**
 * Direct HTTP fetch — local Node fetch with browser-shaped headers, no browser.
 */

import { ProviderError } from '../../errors.js'
import { readText } from '../../http.js'
import { htmlToText, extractTitle, looksLikeHtml } from '../../html.js'
import { contentVerdict } from '../../gate.js'
import { acceptPage } from './normalize.js'

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

export async function fetchDirect(request, rt) {
  const url = String(request?.url ?? '').trim()
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  let res
  try {
    res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
        'accept-language': 'en-US,en;q=0.9',
        'cache-control': 'no-cache',
      },
      signal: rt.signal,
    })
  } catch (err) {
    if (rt.signal?.aborted) throw rt.signal.reason ?? err
    throw new ProviderError('network_error', `direct fetch failed: ${err?.message ?? err}`)
  }
  const contentType = res.headers.get('content-type') ?? ''
  const body = await readText(res, 3_000_000)
  const isHtml = looksLikeHtml(contentType, body)
  const textual = isHtml || /text\/|json|xml|javascript/i.test(contentType)
  if (!textual) throw new ProviderError('unsupported', `direct fetch got non-text content (${contentType || 'unknown'})`, { status: res.status })
  const text = isHtml ? htmlToText(body) : body.trim()
  const [kind, reason] = contentVerdict(res.status, text)
  if (kind !== 'ok') {
    throw new ProviderError(kind === 'empty' ? 'empty' : 'blocked', `direct fetch: ${reason}`, { status: res.status })
  }
  return acceptPage(
    { url: res.url || url, title: isHtml ? extractTitle(body) : '', content: text, status: res.status },
    { provider: 'direct', fresh: true },
  )
}
