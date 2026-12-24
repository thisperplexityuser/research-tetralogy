/**
 * One-URL extraction through the configured fetch stage pipeline.
 * Returns every successful provider result from the winning stage.
 */

import { DEFAULT_FETCH_STAGES } from './catalog.js'
import { normalizeStages, runStages, attemptsSummary } from './pipeline.js'
import { createOperation } from './operation.js'
import { FETCH_ADAPTERS } from './providers/fetch/index.js'
import { formatExtractResults } from './format.js'
import { ProviderError } from './errors.js'

export async function extractUrl(url, options = {}) {
  const { ctx, settings, signal } = options
  const s = settings
  const cleanUrl = String(url ?? '').trim()
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return {
      ok: false,
      url: cleanUrl,
      content: '',
      text: '',
      results: [],
      attempts: [],
      error: 'web_extract needs absolute http(s) URLs',
    }
  }

  const stages = normalizeStages(s.fetchStages, 'fetch', DEFAULT_FETCH_STAGES)
  if (stages.length === 0) {
    return {
      ok: false,
      url: cleanUrl,
      content: '',
      text: '',
      results: [],
      attempts: [],
      error: 'No fetch stages are enabled in the research-tetralogy settings.',
    }
  }

  const op = createOperation(ctx, s)
  const outcome = await runStages({
    stages,
    adapters: FETCH_ADAPTERS,
    request: { url: cleanUrl },
    runtime: {
      ctx,
      settings: s,
      timeoutMs: s.fetchProviderTimeoutMs,
      withKeys: op.withKeys,
      keysFor: op.keysFor,
    },
    timeoutMs: s.fetchProviderTimeoutMs,
    signal,
  })

  if (!outcome.ok) {
    return {
      ok: false,
      url: cleanUrl,
      content: '',
      text: '',
      results: [],
      attempts: outcome.attempts,
      error: `All extraction providers failed. Attempts: ${attemptsSummary(outcome.attempts)}. The site may be blocking this server's IP; report that honestly instead of guessing.`,
    }
  }

  const formatted = formatExtractResults(outcome.results, {
    maxTotalChars: Number(options.maxChars) > 0 ? Number(options.maxChars) : s.maxContentChars,
    maxPerProvider: s.maxProviderContentChars,
  })
  const primary = outcome.results[0].value
  return {
    ok: true,
    url: primary.finalUrl || cleanUrl,
    title: primary.title || '',
    stage: outcome.stage,
    results: outcome.results,
    attempts: outcome.attempts,
    content: outcome.results.map((r) => r.value.content).join('\n\n'),
    text: formatted.text,
    truncated: formatted.truncated,
  }
}

export function extractErrorMessage(err) {
  if (err instanceof ProviderError) return `${err.code}: ${err.message}`
  return String(err?.message ?? err)
}
