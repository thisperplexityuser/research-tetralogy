/**
 * Linkup Fetch — POST https://api.linkup.so/v1/fetch
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { acceptPage, titleFromMarkdown } from './normalize.js'

const ENDPOINT = 'https://api.linkup.so/v1/fetch'

export async function fetchLinkup(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('linkup', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Linkup API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Linkup',
      signal: rt.signal,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ url, renderJs: true }),
    })
    const content = String(data?.markdown ?? data?.content ?? '').trim()
    return acceptPage(
      { url, title: data?.title ?? titleFromMarkdown(content), content, status: 200 },
      { provider: 'linkup', fresh: true },
    )
  })
}
