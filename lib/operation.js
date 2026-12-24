/**
 * One logical search/fetch operation: resolves each provider's keys once per
 * operation (no caching across operations, so credential changes apply on the
 * next call) and runs a keyed adapter through the shared key ring.
 */

import { PROVIDERS } from './catalog.js'
import { resolveProviderKeys } from './credentials.js'
import { rotateKeys } from './keyring.js'
import { ProviderError } from './errors.js'

export function createOperation(ctx, settings) {
  const keyCache = new Map()

  async function keysFor(provider) {
    if (keyCache.has(provider)) return keyCache.get(provider)
    const promise = resolveProviderKeys(ctx, provider, settings)
    keyCache.set(provider, promise)
    return promise
  }

  return {
    settings,
    ctx,
    keysFor,

    /**
     * Run `run(key)` with the provider's next healthy key. Keyless providers
     * call `run(null)`. `optionalKey` providers try keyless when no key is
     * configured (or all keys are cooling down).
     */
    async withKeys(provider, run) {
      const meta = PROVIDERS[provider]
      if (!meta) throw new ProviderError('unsupported', `unknown provider "${provider}"`)
      if (meta.keyless) return run(null)
      const keys = await keysFor(provider)
      if (keys.length === 0) {
        if (meta.optionalKey) return run(null)
        throw new ProviderError('missing_key', `${provider} has no API key configured`)
      }
      try {
        return await rotateKeys(provider, keys, run, {
          cooldownMs: settings.keyCooldownMs,
          errorCooldownMs: settings.keyErrorCooldownMs,
        })
      } catch (err) {
        if (meta.optionalKey && err instanceof ProviderError && (err.code === 'keys_exhausted' || err.code === 'auth_error' || err.code === 'quota_exceeded')) {
          return run(null)
        }
        throw err
      }
    },
  }
}
