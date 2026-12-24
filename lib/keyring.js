/**
 * Key ring: rotates through a provider's keys and cools down keys that hit a
 * quota, rate-limit, or auth failure. State is in-memory and shared by every
 * plugin instance in the process (search + fetch share one key list per
 * provider, so a quota failure in one half also skips the key in the other).
 */

import { createHash } from 'node:crypto'
import { ProviderError, classifyError, isKeyFailure } from './errors.js'

const STATE = new Map()

function stateFor(provider) {
  let state = STATE.get(provider)
  if (!state) {
    state = { nextIndex: 0, cooldown: new Map() }
    STATE.set(provider, state)
  }
  return state
}

function hashKey(value) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 16)
}

function sanitizeError(err, keyValue) {
  const message = String(err?.message ?? err ?? '')
  const secret = String(keyValue ?? '')
  if (!secret || !message.includes(secret)) return err
  const clean = message.split(secret).join('[redacted]')
  if (err instanceof ProviderError) {
    return new ProviderError(err.code, clean, { status: err.status, retryable: err.retryable })
  }
  return new ProviderError(classifyError(err), clean)
}

function isCooling(state, value, now) {
  const until = state.cooldown.get(hashKey(value))
  if (until === undefined) return false
  if (until <= now) {
    state.cooldown.delete(hashKey(value))
    return false
  }
  return true
}

export function resetKeyState() {
  STATE.clear()
}

export function keyStateSnapshot() {
  const out = {}
  for (const [provider, state] of STATE.entries()) {
    out[provider] = { nextIndex: state.nextIndex, cooled: state.cooldown.size }
  }
  return out
}

/**
 * Try the provider's available keys in round-robin order until one succeeds,
 * a key failure puts the key in cooldown, or a non-key error stops rotation.
 *
 * @template T
 * @param {string} provider
 * @param {Array<{ value: string, ref: string|null, source: string }>} keys
 * @param {(key: { value: string, ref: string|null, source: string }, index: number) => Promise<T>} run
 * @param {{ cooldownMs?: number, errorCooldownMs?: number, signal?: AbortSignal, now?: () => number }} [options]
 * @returns {Promise<T>}
 */
export async function rotateKeys(provider, keys, run, options = {}) {
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new ProviderError('missing_key', `${provider} has no API key configured`)
  }
  const now = options.now ?? (() => Date.now())
  const cooldownMs = Number(options.cooldownMs) > 0 ? Number(options.cooldownMs) : 24 * 60 * 60 * 1000
  const errorCooldownMs = Number(options.errorCooldownMs) > 0 ? Number(options.errorCooldownMs) : 60 * 1000
  const state = stateFor(provider)
  const startIndex = state.nextIndex
  let lastError = null

  for (let attempt = 0; attempt < keys.length; attempt += 1) {
    if (options.signal?.aborted) throw options.signal.reason ?? new Error('aborted')
    const index = (startIndex + attempt) % keys.length
    const key = keys[index]
    if (isCooling(state, key.value, now())) continue

    try {
      const result = await run(key, index)
      state.nextIndex = (index + 1) % keys.length
      return result
    } catch (rawErr) {
      const err = sanitizeError(rawErr, key.value)
      const code = classifyError(err)
      lastError = err
      if (isKeyFailure(code)) {
        state.cooldown.set(hashKey(key.value), now() + cooldownMs)
        state.nextIndex = (index + 1) % keys.length
        if (options.signal?.aborted) throw options.signal.reason ?? err
        continue
      }
      if (code === 'timeout' || code === 'network_error' || code === 'vendor_error') {
        // The key may be healthy; cool it briefly to avoid repeatedly picking a
        // provider or account that is failing on the network side.
        state.cooldown.set(hashKey(key.value), now() + errorCooldownMs)
      }
      throw err instanceof ProviderError ? err : new ProviderError(code, String(err?.message ?? err))
    }
  }

  if (lastError) {
    throw lastError instanceof ProviderError
      ? lastError
      : new ProviderError(classifyError(lastError), String(lastError?.message ?? lastError))
  }
  throw new ProviderError('keys_exhausted', `${provider} has no usable API key (all keys are in cooldown)`)
}
