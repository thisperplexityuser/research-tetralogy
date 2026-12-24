/**
 * You.com Contents — POST https://ydc-index.io/v1/contents (deprecated but live)
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { htmlToText, looksLikeHtml } from '../../html.js'
import { acceptPage, titleFromMarkdown } from './normalize.js'

const ENDPOINT = 'https://ydc-index.io/v1/contents'

export async function fetchYoucom(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('youcom', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'You.com API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'You.com',
      signal: rt.signal,
      headers: {
        'X-API-Key': key.value,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ urls: [url], formats: ['markdown'] }),
    })
    const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []
    const page = list.find((item) => item?.url === url) ?? list[0]
    if (!page) throw new ProviderError('empty', 'You.com contents returned no page for this URL')
    const raw = String(page.markdown ?? page.html ?? '')
    const content = page.markdown
      ? raw.trim()
      : looksLikeHtml('', raw)
        ? htmlToText(raw)
        : raw.trim()
    return acceptPage(
      {
        url: page.url ?? url,
        title: page.title ?? titleFromMarkdown(content),
        content,
        status: 200,
      },
      { provider: 'youcom', fresh: true },
    )
  })
}
