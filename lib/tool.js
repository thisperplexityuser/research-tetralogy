/**
 * `web_extract` — the DSH model-facing multi-URL extraction tool.
 *
 * The built-in `web_fetch` tool is single-URL and its preset timeout budget is
 * short; this tool accepts up to six URLs, has its own larger timeout budget
 * (240 s via ToolDefinition.timeoutMs) and reports which layer served each
 * URL. Both tools share the same five-layer chain.
 */

import { defineTool } from '@deepseek-ai/dsh-tools'
import { extractUrl } from './extract.js'

export const MAX_URLS = 6

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    text: { type: 'string', required: true },
  },
}

const renderText = (_args, value) => [{ type: 'text', text: value.text }]

function intOr(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.trunc(n) : fallback
}

/**
 * @param {any} ctx - plugin context with the `tools` service.
 * @param {() => Record<string, any>} settings - live settings snapshot.
 */
export function registerWebExtractTool(ctx, settings) {
  ctx.tools.register(defineTool({
    name: 'web_extract',
    description: 'Extract readable content from one or more URLs through a five-layer fallback chain: local HTTP fetch -> Tavily extract -> headless Chrome over CDP -> Chrome/Exa -> Firecrawl -> Wayback/archive.today. Use this for pages that block a plain fetcher, JavaScript-heavy pages, or when you need several pages at once. Returns, per URL, the text and the layer that served it (freshness is included: live, provisional index copy, or archived snapshot).',
    parameters: {
      urls: {
        type: 'array',
        required: true,
        items: { type: 'string' },
        description: '1 to 6 absolute http(s) URLs to extract.',
      },
      max_chars: {
        type: 'number',
        description: 'Maximum characters of content returned per URL (default 20000, range 500..200000).',
      },
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: renderText,
    },
    timeoutMs: 240_000,
    async execute(args, exec) {
      const s = settings()
      const raw = Array.isArray(args?.urls) ? args.urls : []
      const urls = []
      for (const u of raw) {
        const clean = String(u ?? '').trim()
        if (clean && !urls.includes(clean)) urls.push(clean)
        if (urls.length >= MAX_URLS) break
      }
      if (urls.length === 0) throw new Error('web_extract needs at least one non-empty URL')
      const perCap = Math.min(200_000, Math.max(500, intOr(args?.max_chars, 20_000)))

      const parts = []
      for (const url of urls) {
        let block
        try {
          const result = await extractUrl(url, {
            keys: {
              tavily: String(s.tavilyApiKey ?? '').trim(),
              exa: String(s.exaApiKey ?? '').trim(),
              firecrawl: String(s.firecrawlApiKey ?? '').trim(),
            },
            cdpUrl: s.cdpUrl,
            signal: exec?.signal,
            fetcherTimeoutMs: s.fetcherTimeoutMs,
            tavilyExtractTimeoutMs: s.tavilyExtractTimeoutMs,
            chromeTimeoutMs: s.chromeTimeoutMs,
            firecrawlTimeoutMs: s.firecrawlTimeoutMs,
            archiveTimeoutMs: s.archiveTimeoutMs,
            maxContentChars: perCap,
          })
          if (result.ok) {
            block = `## ${result.url || url}\n${result.text}`
          } else {
            block = `## ${url}\nERROR: ${result.error}`
          }
        } catch (err) {
          if (exec?.signal?.aborted) throw err
          block = `## ${url}\nERROR: ${err?.message ?? String(err)}`
        }
        parts.push(block)
      }
      return { text: parts.join('\n\n---\n\n') }
    },
  }))
}
