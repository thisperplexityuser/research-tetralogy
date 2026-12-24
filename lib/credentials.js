/**
 * Credential-store access for provider API keys.
 *
 * Keys live in the DSH credential store (`ctx.credentials`) as references named
 * `RST_<PROVIDER>_KEY_1` … `_10`. The legacy inline config fields
 * (`tavilyApiKey`, `exaApiKey`, `firecrawlApiKey`) are read only when no
 * credential-store key exists for that provider, so old profiles keep working
 * and fresh installs never need a secret in plugin config.
 */

import { PROVIDERS, MAX_KEYS_PER_PROVIDER } from './catalog.js'

export function keyRefName(provider, index) {
  const meta = PROVIDERS[provider]
  if (!meta?.keyRef) return null
  return `${meta.keyRef}_${index}`
}

function credentialService(ctx) {
  try {
    if (ctx && typeof ctx.get === 'function') {
      const svc = ctx.get('credentials')
      if (svc) return svc
    }
  } catch {
    /* fall through */
  }
  try {
    return ctx?.credentials ?? null
  } catch {
    return null
  }
}

function legacyKey(provider, settings) {
  const field = PROVIDERS[provider]?.legacy
  if (!field) return ''
  return String(settings?.[field] ?? '').trim()
}

/**
 * Resolve every configured key for one provider, in order.
 * @returns {Promise<Array<{ value: string, ref: string | null, source: string }>>}
 */
export async function resolveProviderKeys(ctx, provider, settings) {
  const meta = PROVIDERS[provider]
  if (!meta) return []
  if (meta.keyless) return []

  const out = []
  const seen = new Set()
  const creds = credentialService(ctx)

  if (creds && typeof creds.resolve === 'function') {
    for (let i = 1; i <= MAX_KEYS_PER_PROVIDER; i += 1) {
      const ref = keyRefName(provider, i)
      if (!ref) break
      let hit
      try {
        hit = await creds.resolve(ref)
      } catch {
        continue
      }
      const value = String(hit?.value ?? '').trim()
      if (!value || seen.has(value)) continue
      seen.add(value)
      out.push({ value, ref, source: String(hit?.source ?? 'store') })
    }
  }

  if (out.length === 0) {
    const legacy = legacyKey(provider, settings)
    if (legacy) out.push({ value: legacy, ref: null, source: 'config' })
  }

  return out
}

export function hasLegacyProviderKey(provider) {
  return Boolean(PROVIDERS[provider]?.legacy)
}

export function allKeyRefs(provider) {
  const meta = PROVIDERS[provider]
  if (!meta?.keyRef) return []
  return Array.from({ length: MAX_KEYS_PER_PROVIDER }, (_, i) => `${meta.keyRef}_${i + 1}`)
}
