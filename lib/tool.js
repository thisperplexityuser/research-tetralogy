/**
 * `web_extract` — the DSH model-facing multi-URL extraction tool.
 * Accepts up to six URLs, has its own 240 s timeout budget, and returns every
 * successful provider result per URL through the same ordered stage pipeline.
 */

import { defineTool } from '@deepseek-ai/dsh-tools'
import { extractUrl, extractErrorMessage } from './extract.js'

export const MAX_URLS = 6

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    text: { type: 'string', required: true },
  },
}

function intOr(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.trunc(n) : fallback
}

/**
 * @param {any} ctx - plugin context with the `tools` service.
 * @param {() => Record<string, any>} settings - live settings snapshot.
 */
export function registerWebExtractTool(ctx, settings) {
  const tool = defineTool({
    name: 'web_extract',
    description:
      'Extract readable content from one or more URLs through the configured ordered extraction stages (API providers first, keyless direct HTTP / Chrome CDP / archive last). Providers in the same stage run in parallel, and every successful result from the winning stage is returned, each with its provider and freshness. Use this for pages that block a plain fetcher, JavaScript-heavy pages, or when you need several pages at once.',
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
      render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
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
        try {
          const result = await extractUrl(url, {
            ctx,
            settings: s,
            signal: exec?.signal,
            maxChars: perCap,
          })
          parts.push(result.ok ? `## ${result.url || url}\n${result.text}` : `## ${url}\nERROR: ${result.error}`)
        } catch (err) {
          if (exec?.signal?.aborted) throw err
          parts.push(`## ${url}\nERROR: ${extractErrorMessage(err)}`)
        }
      }
      return { text: parts.join('\n\n===\n\n') }
    },
  })
  return ctx.tools.register(tool)
}
