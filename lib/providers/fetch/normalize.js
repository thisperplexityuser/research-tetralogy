/**
 * Fetch result acceptance: every provider answer passes the shared gate
 * (no challenge markers, status < 400, at least 50 chars of readable text).
 */

import { contentVerdict } from '../../gate.js'
import { ProviderError } from '../../errors.js'

export function acceptPage(result, options = {}) {
  const { provider, fresh = true, provisional = false, extra = {} } = options
  const status = result?.status ?? null
  const content = String(result?.content ?? '').trim()
  if (!content) throw new ProviderError('empty', `${provider} returned empty content`, { status })
  const [kind, reason] = contentVerdict(status, content)
  if (kind !== 'ok') {
    throw new ProviderError(kind === 'empty' ? 'empty' : 'blocked', `${provider}: ${reason}`, { status })
  }
  return {
    provider,
    title: String(result?.title ?? '').trim(),
    content,
    finalUrl: String(result?.finalUrl ?? result?.url ?? '').trim(),
    status,
    fresh: Boolean(fresh) && !provisional,
    provisional: Boolean(provisional),
    extra: { ...(result?.extra ?? {}), ...(extra ?? {}) },
  }
}

export function titleFromMarkdown(markdown) {
  const match = /^\s*#\s+(.+?)\s*$/m.exec(String(markdown ?? ''))
  return match ? match[1].trim() : ''
}
