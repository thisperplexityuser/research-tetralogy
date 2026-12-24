/**
 * Outcrawl Scrape — POST https://api.outcrawl.ai/v1/scrape
 */

import { ProviderError } from '../../errors.js'
import { requestJson, str } from '../common.js'
import { acceptPage, titleFromMarkdown } from './normalize.js'

const ENDPOINT = 'https://api.outcrawl.ai/v1/scrape'

export async function fetchOutcrawl(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('outcrawl', async (key) => {
    if (!key?.value) throw new ProviderError('missing_key', 'Outcrawl API key is not configured')
    const { data } = await requestJson(ENDPOINT, {
      method: 'POST',
      label: 'Outcrawl',
      signal: rt.signal,
      headers: {
        authorization: `Bearer ${key.value}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ url, formats: ['markdown'] }),
    })
    const page = data?.data ?? data ?? {}
    const content = String(page.markdown ?? page.content ?? data?.markdown ?? '').trim()
    return acceptPage(
      {
        url: page.url ?? data?.url ?? url,
        title: page.title ?? page.metadata?.title ?? data?.title ?? titleFromMarkdown(content),
        content,
        status: 200,
      },
      { provider: 'outcrawl', fresh: true },
    )
  })
}
