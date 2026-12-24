/**
 * Generic ordered-stage pipeline.
 *
 * A pipeline is an array of stages; each stage has `providers: string[]`.
 * Providers in one stage run in parallel. The first stage that produces at
 * least one successful result ends the pipeline, and every successful result
 * in that stage is returned (so an agent can receive all of them). An empty
 * or all-failed stage continues to the next stage.
 */

import { PROVIDERS } from './catalog.js'
import { ProviderError, classifyError, shortReason } from './errors.js'

/** Filter a configured stage list to known providers of the section, dedupe. */
export function normalizeStages(stages, section, fallback) {
  if (!Array.isArray(stages)) {
    return (fallback ?? []).map((s) => ({ providers: [...(s.providers ?? [])] }))
  }
  const seen = new Set()
  const out = []
  for (const raw of stages) {
    const ids = Array.isArray(raw?.providers) ? raw.providers : []
    const providers = []
    for (const id of ids) {
      const meta = PROVIDERS[id]
      if (!meta || !meta.sections.includes(section) || seen.has(id)) continue
      seen.add(id)
      providers.push(id)
    }
    if (providers.length > 0) out.push({ providers })
  }
  return out
}

function abortableTimeout(fn, parentSignal, timeoutMs) {
  const controller = new AbortController()
  const timeoutError = new ProviderError('timeout', `provider timed out after ${timeoutMs}ms`)
  const onParentAbort = () => controller.abort(parentSignal?.reason ?? new Error('aborted'))
  if (parentSignal?.aborted) onParentAbort()
  else parentSignal?.addEventListener('abort', onParentAbort, { once: true })

  let timer
  const abortPromise = new Promise((_, reject) => {
    controller.signal.addEventListener('abort', () => {
      reject(controller.signal.reason ?? new Error('aborted'))
    }, { once: true })
  })
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort(timeoutError)
      reject(timeoutError)
    }, Math.max(1, Number(timeoutMs) || 1))
  })

  return Promise.race([
    Promise.resolve().then(() => fn(controller.signal)),
    abortPromise,
    timeoutPromise,
  ]).finally(() => {
    clearTimeout(timer)
    parentSignal?.removeEventListener('abort', onParentAbort)
  })
}

/**
 * @param {{
 *   stages: Array<{ providers: string[] }>,
 *   adapters: Record<string, (request: any, runtime: any) => Promise<any>>,
 *   request: any,
 *   runtime: any,
 *   timeoutMs: number,
 *   signal?: AbortSignal,
 *   onAttempt?: (attempt: object) => void,
 * }} args
 */
export async function runStages({ stages, adapters, request, runtime, timeoutMs, signal, onAttempt }) {
  const attempts = []
  const record = (attempt) => {
    attempts.push(attempt)
    try {
      onAttempt?.(attempt)
    } catch {
      /* observer failures must not break the pipeline */
    }
  }

  for (let stageIndex = 0; stageIndex < stages.length; stageIndex += 1) {
    if (signal?.aborted) throw signal.reason ?? new Error('aborted')
    const stage = stages[stageIndex]

    const taskResults = await Promise.all(
      stage.providers.map(async (provider) => {
        const started = Date.now()
        try {
          if (signal?.aborted) throw signal.reason ?? new Error('aborted')
          const adapter = adapters[provider]
          if (typeof adapter !== 'function') {
            throw new ProviderError('unsupported', `no adapter for "${provider}"`)
          }
          const value = await abortableTimeout((providerSignal) => adapter(request, {
            ...runtime,
            signal: providerSignal,
          }), signal, timeoutMs)
          if (value === undefined || value === null) {
            throw new ProviderError('empty', `${provider} returned no result`)
          }
          record({ stage: stageIndex + 1, provider, ok: true, code: 'ok', ms: Date.now() - started })
          return { provider, value }
        } catch (err) {
          const code = classifyError(err)
          record({
            stage: stageIndex + 1,
            provider,
            ok: false,
            code,
            reason: shortReason(err),
            ms: Date.now() - started,
          })
          if (signal?.aborted) return null
          return null
        }
      }),
    )

    const successes = taskResults.filter(Boolean)
    if (successes.length > 0) {
      return { ok: true, stage: stageIndex + 1, results: successes, attempts }
    }
  }

  return { ok: false, stage: null, results: [], attempts }
}

export function attemptsSummary(attempts) {
  return attempts
    .map((a) => `s${a.stage}/${a.provider}=${a.ok ? 'ok' : a.code}`)
    .join(', ')
}
