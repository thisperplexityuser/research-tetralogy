/**
 * Small shared helpers for provider adapters: bounded HTTP, JSON parsing,
 * source normalization, and merge of parallel search results.
 */

import { readText } from '../http.js'
import { ProviderError, httpError } from '../errors.js'

export async function requestText(url, options = {}) {
  const {
    method = 'GET',
    headers = {},
    body,
    signal,
    label = 'provider',
    maxBytes = 3_000_000,
    redirect = 'follow',
  } = options
  const res = await fetch(url, { method, headers, body, signal, redirect })
  const text = await readText(res, maxBytes)
  if (!res.ok) throw httpError(res.status, text, label)
  return { status: res.status, headers: res.headers, text, url: res.url }
}

export async function requestJson(url, options = {}) {
  const { label = 'provider' } = options
  const { status, headers, text, url: finalUrl } = await requestText(url, options)
  try {
    return { status, headers, data: JSON.parse(text), url: finalUrl }
  } catch {
    throw new ProviderError('vendor_error', `${label} returned non-JSON response`, { status })
  }
}

export function str(value, limit = 0) {
  const s = String(value ?? '').trim()
  return limit > 0 ? s.slice(0, limit) : s
}

export function isoDate(value) {
  if (!value) return undefined
  const text = String(value).trim()
  if (!text) return undefined
  const parsed = Date.parse(text)
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text : undefined
}

export function normalizeSources(rawList) {
  const out = []
  for (const raw of Array.isArray(rawList) ? rawList : []) {
    const url = str(raw?.url)
    if (!url || !/^https?:\/\//i.test(url)) continue
    const source = { url }
    const title = str(raw?.title)
    if (title) source.title = title
    const snippet = str(raw?.snippet ?? raw?.description ?? raw?.content, 500)
    if (snippet) source.snippet = snippet
    const summary = str(raw?.summary ?? raw?.content ?? raw?.snippet)
    if (summary) source.summary = summary
    const publishedAt = isoDate(raw?.publishedAt ?? raw?.published_at ?? raw?.publishedDate ?? raw?.published)
    if (publishedAt) source.publishedAt = publishedAt
    out.push(source)
  }
  return out
}

export function urlKey(url) {
  try {
    const u = new URL(url)
    u.hash = ''
    return `${u.protocol}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`
  } catch {
    return String(url)
  }
}

export function dedupeSources(sources, limit) {
  const out = []
  const seen = new Set()
  for (const source of sources) {
    const key = urlKey(source.url)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(source)
    if (limit && out.length >= limit) break
  }
  return out
}

/**
 * Merge the successful results of one parallel stage.
 * @param {Array<{ provider: string, value: { sources: any[], content?: string } }>} results
 */
export function mergeSearchResults(results) {
  const sources = []
  const contents = []
  for (const { provider, value } of results) {
    if (Array.isArray(value?.sources)) sources.push(...value.sources)
    const content = str(value?.content)
    if (content) contents.push(`[${provider}]\n${content}`)
  }
  const merged = { sources: dedupeSources(sources), truncated: false }
  if (contents.length > 0) merged.content = contents.join('\n\n')
  return merged
}
