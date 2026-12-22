/**
 * Tavily API calls: /search (our web_search provider) and /extract (layer 2 of
 * the smart-extract chain). Keyed requests use `Authorization: Bearer`.
 */

import { withTimeout } from './http.js'

export const TAVILY_BASE_URL = 'https://api.tavily.com'
const SEARCH_LIMIT_CAP = 20

function headers(apiKey) {
  return {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }
}

function errorDetail(text) {
  return String(text ?? '').replace(/\s+/g, ' ').slice(0, 300)
}

/**
 * Run a Tavily search and map the hit list to the DSH `WebSearchResult` shape.
 * @param {{ query: string, maxResults?: number, apiKey: string, signal?: AbortSignal, timeoutMs?: number }} args
 */
export async function tavilySearch({ query, maxResults, apiKey, signal, timeoutMs = 30_000 }) {
  if (!apiKey) throw new Error('Tavily API key is not configured')
  const limit = Math.min(Math.max(1, Number.isFinite(Number(maxResults)) ? Math.trunc(Number(maxResults)) : 5), SEARCH_LIMIT_CAP)
  const payload = {
    query: String(query ?? ''),
    max_results: limit,
    include_raw_content: false,
    include_images: false,
  }
  const res = await fetch(`${TAVILY_BASE_URL}/search`, {
    method: 'POST',
    headers: headers(apiKey),
    body: JSON.stringify(payload),
    signal: withTimeout(signal, timeoutMs),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Tavily search HTTP ${res.status}: ${errorDetail(body)}`)
  }
  const data = await res.json()
  const sources = (Array.isArray(data?.results) ? data.results : []).map((r) => {
    const content = String(r?.content ?? '')
    const source = {
      url: String(r?.url ?? ''),
      title: String(r?.title ?? ''),
      snippet: content.slice(0, 500),
      summary: content,
    }
    if (r?.published_date) {
      const d = new Date(r.published_date)
      if (!Number.isNaN(d.getTime())) source.publishedAt = d.toISOString()
    }
    return source
  })
  const out = { sources, truncated: false }
  if (typeof data?.answer === 'string' && data.answer.trim().length > 0) out.content = data.answer.trim()
  return out
}

/**
 * Run Tavily's /extract for one URL and return `{ url, title, content }` or
 * throw with the vendor's error text.
 * @param {{ url: string, apiKey: string, signal?: AbortSignal, timeoutMs?: number }} args
 */
export async function tavilyExtract({ url, apiKey, signal, timeoutMs = 45_000 }) {
  if (!apiKey) throw new Error('Tavily API key is not configured')
  const res = await fetch(`${TAVILY_BASE_URL}/extract`, {
    method: 'POST',
    headers: headers(apiKey),
    body: JSON.stringify({ urls: [url], include_images: false }),
    signal: withTimeout(signal, timeoutMs),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Tavily extract HTTP ${res.status}: ${errorDetail(body)}`)
  }
  const data = await res.json()
  const results = Array.isArray(data?.results) ? data.results : []
  const failed = Array.isArray(data?.failed_results) ? data.failed_results : []
  const hit = results[0]
  if (!hit) {
    const reason = failed[0]?.error ?? (Array.isArray(data?.failed_urls) && data.failed_urls.length > 0 ? 'extraction failed' : 'no result')
    throw new Error(`Tavily extract returned no content: ${errorDetail(reason)}`)
  }
  return {
    url: String(hit.url ?? url),
    title: String(hit.title ?? ''),
    content: String(hit.raw_content ?? hit.content ?? ''),
  }
}
