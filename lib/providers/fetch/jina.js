/**
 * Jina Reader — GET https://r.jina.ai/<url>
 * Works with a key (10M one-time tokens) or keyless (20 requests/minute).
 */

import { ProviderError } from '../../errors.js'
import { requestText, str } from '../common.js'
import { acceptPage, titleFromMarkdown } from './normalize.js'

function parseJina(text) {
  const raw = String(text ?? '').replace(/\r\n?/g, '\n').trim()
  let title = ''
  const titleMatch = raw.match(/^Title:\s*(.+)$/m)
  if (titleMatch) title = titleMatch[1].trim()
  const marker = 'Markdown Content:'
  const index = raw.indexOf(marker)
  const content = index >= 0 ? raw.slice(index + marker.length).trim() : raw
  return { title: title || titleFromMarkdown(content), content }
}

export async function fetchJina(request, rt) {
  const url = str(request?.url)
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')
  return rt.withKeys('jina', async (key) => {
    const headers = {
      accept: 'text/plain, text/markdown, text/html',
      'X-Return-Format': 'markdown',
    }
    if (key?.value) headers.authorization = `Bearer ${key.value}`
    const res = await requestText(`https://r.jina.ai/${url}`, {
      method: 'GET',
      label: 'Jina Reader',
      signal: rt.signal,
      headers,
      maxBytes: 4_000_000,
    })
    const parsed = parseJina(res.text)
    return acceptPage(
      { url, title: parsed.title, content: parsed.content, status: 200 },
      { provider: 'jina', fresh: true },
    )
  })
}
