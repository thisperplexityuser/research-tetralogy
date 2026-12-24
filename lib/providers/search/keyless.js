/**
 * Keyless search providers: DuckDuckGo HTML, Bing HTML, You.com free endpoint,
 * and the anonymous MCP endpoints of Keenable and Exa.
 *
 * These are the last-resort stage of the default search pipeline. They need no
 * API key and no quota, but datacenter IPs can be throttled or blocked.
 */

import { ProviderError } from '../../errors.js'
import { requestText, normalizeSources, dedupeSources, str } from '../common.js'
import { decodeEntities } from '../../html.js'

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

function stripTags(html) {
  return decodeEntities(String(html ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function extractDdgUrl(rel) {
  if (!rel) return null
  const m = String(rel).match(/uddg=([^&]+)/)
  if (m) {
    try {
      return decodeURIComponent(m[1].replace(/&amp;/g, '&'))
    } catch {
      return m[1]
    }
  }
  if (String(rel).startsWith('//')) return `https:${rel}`
  return rel
}

function extractBingUrl(href) {
  if (!href) return href
  const url = decodeEntities(String(href))
  if (!/^https?:\/\/(www\.)?bing\.com\/ck\/a/i.test(url)) return url
  try {
    const u = new URL(url).searchParams.get('u')
    if (!u) return url
    const b64 = u.startsWith('a1') ? u.slice(2) : u
    const decoded = Buffer.from(b64.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    return /^https?:\/\//i.test(decoded) ? decoded : url
  } catch {
    return url
  }
}

export async function searchDdg(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  const params = new URLSearchParams({ q: query, adlt: '-1' })
  const { text } = await requestText(`https://html.duckduckgo.com/html/?${params}`, {
    method: 'GET',
    label: 'DuckDuckGo',
    signal: rt.signal,
    headers: {
      'user-agent': UA,
      accept: 'text/html,application/xhtml+xml',
      'accept-language': 'en-US,en;q=0.9',
    },
  })
  const blocks = text.match(/<div class="result results_links[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/g) ?? []
  const sources = []
  for (const block of blocks) {
    const urlMatch = block.match(/<a[^>]*class="result__a"[^>]*href="([^"]*)"/)
    const titleMatch = block.match(/<a[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/)
    const snippetMatch = block.match(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/)
    const url = extractDdgUrl(urlMatch?.[1])
    if (!url || !/^https?:\/\//i.test(url)) continue
    sources.push({
      url,
      title: titleMatch ? stripTags(titleMatch[1]) : undefined,
      snippet: snippetMatch ? stripTags(snippetMatch[1]) : undefined,
    })
  }
  return { sources: dedupeSources(normalizeSources(sources), request?.maxResults), truncated: false }
}

export async function searchBing(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  const params = new URLSearchParams({ q: query, adlt: 'off' })
  const { text } = await requestText(`https://www.bing.com/search?${params}`, {
    method: 'GET',
    label: 'Bing',
    signal: rt.signal,
    headers: {
      'user-agent': UA,
      accept: 'text/html,application/xhtml+xml',
      'accept-language': 'en-US,en;q=0.9',
    },
  })
  const blocks = text.match(/<li class="b_algo"[\s\S]*?<\/li>/g) ?? []
  const sources = []
  for (const block of blocks) {
    const hrefMatch = block.match(/<a[^>]*href="(https?:\/\/[^"]+)"/)
    const titleMatch = block.match(/<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/h2>/)
    const snippetMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/)
    if (!hrefMatch) continue
    sources.push({
      url: extractBingUrl(hrefMatch[1]),
      title: titleMatch ? stripTags(titleMatch[1]) : undefined,
      snippet: snippetMatch ? stripTags(snippetMatch[1]) : undefined,
    })
  }
  return { sources: dedupeSources(normalizeSources(sources), request?.maxResults), truncated: false }
}

export async function searchYouFree(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  const limit = Math.min(Math.max(1, Number(request?.maxResults) || 10), 20)
  const params = new URLSearchParams({ query, count: String(limit) })
  const { text } = await requestText(`https://api.you.com/v1/agents/search?${params}`, {
    method: 'GET',
    label: 'You.com free',
    signal: rt.signal,
    headers: { accept: 'application/json', 'user-agent': 'deepseek-harness/research-tetralogy' },
  })
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new ProviderError('vendor_error', 'You.com free returned non-JSON response')
  }
  const hits = Array.isArray(data?.results?.web)
    ? data.results.web
    : Array.isArray(data?.results)
      ? data.results
      : []
  const sources = normalizeSources(hits.map((r) => ({
    url: r.url,
    title: r.title,
    snippet: Array.isArray(r.snippets) ? r.snippets.filter(Boolean).join(' ') : r.description,
  })))
  return { sources: dedupeSources(sources, request?.maxResults), truncated: false }
}

function parseSseOrJson(text) {
  const raw = String(text ?? '').trim()
  if (!raw) throw new Error('empty MCP response')
  if (raw.startsWith('{') || raw.startsWith('[')) {
    try {
      return JSON.parse(raw)
    } catch {
      /* fall through to SSE */
    }
  }
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (!payload || payload === '[DONE]') continue
    try {
      return JSON.parse(payload)
    } catch {
      /* next line */
    }
  }
  throw new Error('unparseable MCP response')
}

async function callMcp(url, toolName, args, label, signal) {
  const { text } = await requestText(url, {
    method: 'POST',
    label,
    signal,
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'user-agent': UA,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    }),
  })
  let data
  try {
    data = parseSseOrJson(text)
  } catch (err) {
    throw new ProviderError('vendor_error', `${label} returned an unreadable response`)
  }
  if (data?.error) throw new ProviderError('vendor_error', `${label} error: ${str(data.error?.message ?? data.error, 200)}`)
  const content = Array.isArray(data?.result?.content) ? data.result.content : []
  const bodyText = content.filter((b) => b?.type === 'text').map((b) => b.text).join('\n')
  if (data?.result?.isError) throw new ProviderError('blocked', `${label} error: ${str(bodyText, 200)}`)
  return bodyText
}

export async function searchKeenableMcp(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  const bodyText = await callMcp('https://api.keenable.ai/mcp', 'search_web_pages', { query }, 'Keenable MCP', rt.signal)
  const blocks = String(bodyText).replace(/\r\n?/g, '\n').split(/\n(?=(?:\[[^\]]+\]\s*)?Title:)/)
  const sources = []
  for (const block of blocks) {
    const title = block.match(/^(?:\[[^\]]+\]\s*)?Title: (.+)$/m)?.[1]?.trim()
    const url = block.match(/^(?:\[[^\]]+\]\s*)?URL: (\S+)$/m)?.[1]
    const published = block.match(/^(?:\[[^\]]+\]\s*)?Published: (.+)$/m)?.[1]
      ?? block.match(/^(?:\[[^\]]+\]\s*)?Acquired: (.+)$/m)?.[1]
    const snippets = block.split(/^(?:\[[^\]]+\]\s*)?Snippets:$/m)[1]
      ?.split('\n').filter((l) => l.trim()).slice(0, 3).join(' ')
    if (!url) continue
    sources.push({ url, title, snippet: snippets, publishedAt: published })
  }
  return { sources: dedupeSources(normalizeSources(sources), request?.maxResults), truncated: false }
}

export async function searchExaMcp(request, rt) {
  const query = str(request?.query)
  if (!query) throw new ProviderError('bad_request', 'search query is empty')
  const limit = Math.min(Math.max(1, Number(request?.maxResults) || 5), 20)
  const bodyText = await callMcp('https://mcp.exa.ai/mcp', 'web_search_exa', { query, numResults: limit }, 'Exa MCP', rt.signal)
  const blocks = String(bodyText).split(/\n(?=Title:)/)
  const sources = []
  for (const block of blocks) {
    const title = block.match(/^Title: (.+)$/m)?.[1]?.trim()
    const url = block.match(/^URL: (\S+)$/m)?.[1]
    const published = block.match(/^Published: (.+)$/m)?.[1]
    const highlights = block.split(/^Highlights:$/m)[1]
      ?.split('\n').filter((l) => l.trim() && !l.trim().startsWith('...')).slice(0, 3).join(' ')
    if (!url) continue
    sources.push({ url, title, snippet: highlights, publishedAt: published })
  }
  return { sources: dedupeSources(normalizeSources(sources), request?.maxResults), truncated: false }
}
