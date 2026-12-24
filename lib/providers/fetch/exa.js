/**
 * Exa Contents — POST https://api.exa.ai/contents
 * Answers may come from Exa's index/cache, so the result is marked provisional
 * (never labelled as a live page).
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { acceptPage } from './normalize.js'

const ENDPOINT = 'https://api.exa.ai/contents'

export async function fetchExa(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('exa', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Exa API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Exa',
      signal: rt.signal,
      headers: {
        'x-api-key': key.value,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ urls: [url], text: true }),
    })
    const hit = Array.isArray(data?.results) ? data.results[0] : null
    if (!hit) throw new ProviderError('empty', 'Exa returned no result for this URL')
    return acceptPage(
      {
        url: hit.url ?? url,
        title: hit.title ?? '',
        content: hit.text ?? '',
        status: 200,
      },
      { provider: 'exa', fresh: false, provisional: true },
    )
  })
}
