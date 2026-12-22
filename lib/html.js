/**
 * Tiny dependency-free HTML helpers: entity decoding, tag stripping for
 * readable text, and <title> extraction. The DSH web tool renders HTML to
 * markdown itself; this module produces the plain text our gate inspects and
 * the text body our providers return.
 */

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
  laquo: '\u00ab',
  raquo: '\u00bb',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
}

/** Decode the common named and numeric character references. */
export function decodeEntities(input) {
  let s = String(input ?? '')
  s = s.replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
    try {
      return String.fromCodePoint(parseInt(hex, 16))
    } catch {
      return ''
    }
  })
  s = s.replace(/&#(\d+);/g, (_, dec) => {
    try {
      return String.fromCodePoint(Number(dec))
    } catch {
      return ''
    }
  })
  s = s.replace(/&([a-z]+);/gi, (m, name) => {
    const key = String(name).toLowerCase()
    return key in NAMED_ENTITIES ? NAMED_ENTITIES[key] : m
  })
  return s
}

/**
 * Convert an HTML document/body to readable plain text.
 * @param {string} html
 * @returns {string}
 */
export function htmlToText(html) {
  let s = String(html ?? '')
  s = s
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<template\b[\s\S]*?<\/template>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(?:p|div|li|tr|h[1-6]|section|article|header|footer|aside|blockquote|pre|table|ul|ol|dl|dt|dd)\b[^>]*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' \t ')
    .replace(/<[^>]+>/g, ' ')
  s = decodeEntities(s)
  s = s
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return s
}

/** Extract the document title, if present. */
export function extractTitle(html) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(String(html ?? ''))
  if (!m) return ''
  return decodeEntities(m[1].replace(/\s+/g, ' ').trim())
}

/** Whether the body looks like an HTML document (content-type or sniff). */
export function looksLikeHtml(contentType, body) {
  const ct = String(contentType ?? '').toLowerCase()
  if (ct.includes('html') || ct.includes('xhtml')) return true
  if (ct.includes('text/plain') || ct.includes('application/json')) return false
  return /^\s*(?:<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>])/i.test(String(body ?? '').slice(0, 400))
}
