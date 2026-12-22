/**
 * Shared acceptance gate for every extraction layer.
 *
 * A layer result is accepted only when its text does not carry an anti-bot
 * challenge marker (checked over the first 4000 chars), its HTTP status is
 * below 400 when a status exists, and it carries at least 50 chars of
 * readable text. `empty` means HTTP < 400 but no readable text (a JS shell),
 * which escalates the pipeline to the browser layer instead of Tavily.
 */

export const MIN_CONTENT_CHARS = 50

export const BLOCK_MARKERS = [
  'just a moment',
  'checking your browser',
  'enable javascript and cookies',
  'attention required',
  'access denied',
  'you have been blocked',
  'are you a robot',
  'unusual traffic',
  'connection needs to be verified',
  'verifying you are human',
  'verify you are human',
  'cf-challenge',
  'ddos protection',
  'please enable cookies',
  'enable cookies to continue',
  'complete the security check',
  'security check to access',
  'please complete the security check',
  'captcha',
]

/**
 * @param {number|string|null|undefined} status - HTTP status when one exists.
 * @param {string} text - readable text extracted from the response.
 * @returns {[string, string]} [kind, reason]: kind is 'ok' | 'blocked' | 'empty'.
 */
export function contentVerdict(status, text) {
  const body = String(text ?? '').trim()
  const low = body.slice(0, 4000).toLowerCase()
  if (body.length > 0 && BLOCK_MARKERS.some((m) => low.includes(m))) {
    return ['blocked', 'challenge_marker']
  }
  let httpStatus = null
  if (status !== null && status !== undefined) {
    const n = Number(status)
    httpStatus = Number.isFinite(n) ? n : null
  }
  if (httpStatus !== null && httpStatus >= 400) return ['blocked', `http_${httpStatus}`]
  if (body.length < MIN_CONTENT_CHARS) {
    if (httpStatus !== null && httpStatus < 400) return ['empty', 'short_text']
    return ['blocked', 'short_or_empty']
  }
  return ['ok', '']
}

/**
 * Classify a vendor error message into a compact, model-readable reason.
 * @param {unknown} err
 */
export function classifyVendorError(err) {
  const text = String(err ?? '').toLowerCase()
  if (/(usage limit|quota|exceeded|credit|rate limit|too many requests)/.test(text)) return 'quota_exceeded'
  if (/(401|unauthorized|invalid api key|invalid api_key|forbidden|403)/.test(text)) return 'auth_error'
  if (/(timeout|timed out|abort)/.test(text)) return 'timeout'
  return 'vendor_error'
}
