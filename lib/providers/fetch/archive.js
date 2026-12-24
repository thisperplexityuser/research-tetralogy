/**
 * Wayback Machine / archive.today — dated snapshot, last resort. Not live.
 */

import { ProviderError } from '../../errors.js'
import { requestJson, requestText } from '../common.js'
import { readText } from '../../http.js'
import { htmlToText, extractTitle, looksLikeHtml } from '../../html.js'
import { contentVerdict } from '../../gate.js'
import { acceptPage } from './normalize.js'

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const ARCHIVE_HOSTS = ['archive.ph', 'archive.md', 'archive.li', 'archive.is']

async function readCopy(target, signal) {
  const res = await fetch(target, {
    redirect: 'follow',
    headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5' },
    signal,
  })
  const body = await readText(res, 3_000_000)
  const isHtml = looksLikeHtml(res.headers.get('content-type') ?? '', body)
  const text = isHtml ? htmlToText(body) : body.trim()
  const [kind] = contentVerdict(res.status, text)
  if (kind !== 'ok') return null
  return { status: res.status, title: isHtml ? extractTitle(body) : '', content: text, finalUrl: res.url || target }
}

export async function fetchArchive(request, rt) {
  const url = String(request?.url ?? '').trim()
  if (!url) throw new ProviderError('bad_request', 'fetch URL is empty')

  try {
    const { data } = await requestJson(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`, {
      method: 'GET',
      label: 'Wayback availability',
      signal: rt.signal,
    })
    const snap = data?.archived_snapshots?.closest
    if (snap?.available && snap.url) {
      const copy = await readCopy(snap.url, rt.signal)
      if (copy) {
        return acceptPage(
          { url: copy.finalUrl, title: copy.title, content: copy.content, status: copy.status },
          { provider: 'archive', fresh: false, provisional: true, extra: { snapshot: snap.timestamp || '' } },
        )
      }
    }
  } catch (err) {
    if (rt.signal?.aborted) throw rt.signal.reason ?? err
  }

  for (const host of ARCHIVE_HOSTS) {
    if (rt.signal?.aborted) throw rt.signal.reason ?? new Error('aborted')
    try {
      const copy = await readCopy(`https://${host}/newest/${url}`, rt.signal)
      if (copy) {
        return acceptPage(
          { url: copy.finalUrl, title: copy.title, content: copy.content, status: copy.status },
          { provider: 'archive', fresh: false, provisional: true },
        )
      }
    } catch (err) {
      if (rt.signal?.aborted) throw rt.signal.reason ?? err
    }
  }

  throw new ProviderError('not_found', 'no archived copy found')
}
