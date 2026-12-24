/**
 * Provider error taxonomy shared by adapters, key rotation, and the pipeline.
 */

export class ProviderError extends Error {
  /**
   * @param {string} code - quota_exceeded | rate_limited | auth_error |
   *   timeout | network_error | bad_request | blocked | empty | not_found |
   *   unsupported | missing_key | vendor_error | keys_exhausted
   * @param {string} message
   * @param {{ status?: number | null, retryable?: boolean }} [extra]
   */
  constructor(code, message, extra = {}) {
    super(String(message || code))
    this.name = 'ProviderError'
    this.code = code
    this.status = extra.status ?? null
    this.retryable = extra.retryable ?? false
  }
}

export function classifyHttpStatus(status, detail = '') {
  const text = String(detail ?? '').toLowerCase()
  if (status === 402) return 'quota_exceeded'
  if (status === 429) {
    if (/(quota|credit|billing|insufficient)/.test(text)) return 'quota_exceeded'
    return 'rate_limited'
  }
  if (status === 401 || status === 403) return 'auth_error'
  if (status === 408 || status === 504) return 'timeout'
  if (status === 404) return 'not_found'
  if (status >= 400 && status < 500) {
    if (/(quota|credit|insufficient|limit)/.test(text)) return 'quota_exceeded'
    return 'bad_request'
  }
  if (status >= 500) return 'vendor_error'
  return 'vendor_error'
}

export function classifyError(err) {
  if (err instanceof ProviderError) return err.code
  const name = String(err?.name ?? '').toLowerCase()
  if (name === 'timeaborterror' || name === 'aborterror' || name === 'timeout' || name === 'abort') return 'timeout'
  if (name === 'timeouterror') return 'timeout'
  const text = String(err?.message ?? err ?? '').toLowerCase()
  if (/(usage limit|quota|exceeded|credit|insufficient|billing|payment required)/.test(text)) return 'quota_exceeded'
  if (/(rate limit|too many requests|429)/.test(text)) return 'rate_limited'
  if (/(invalid api key|invalid api_key|unauthorized|forbidden|401|403)/.test(text)) return 'auth_error'
  if (/(timeout|timed out|aborted)/.test(text)) return 'timeout'
  if (/(fetch failed|econn|enotfound|socket|network|tls|dns)/.test(text)) return 'network_error'
  if (/(no api key|missing key|missing_key|not configured)/.test(text)) return 'missing_key'
  return 'vendor_error'
}

export function isKeyFailure(code) {
  return code === 'quota_exceeded' || code === 'rate_limited' || code === 'auth_error'
}

export function shortReason(err, limit = 180) {
  const text = String(err?.message ?? err ?? '')
  return text.replace(/\s+/g, ' ').slice(0, limit)
}

export function httpError(status, detail, label = 'provider') {
  const code = classifyHttpStatus(status, detail)
  const text = String(detail ?? '').replace(/\s+/g, ' ').slice(0, 300)
  return new ProviderError(code, `${label} HTTP ${status}${text ? `: ${text}` : ''}`, { status })
}

export function providerVerdict(result) {
  const status = result?.status ?? null
  const content = String(result?.content ?? '').trim()
  if (!content) return new ProviderError('empty', 'provider returned empty content', { status })
  if (status !== null && status !== undefined && Number(status) >= 400) {
    return new ProviderError('blocked', `provider returned HTTP ${status}`, { status })
  }
  return null
}
