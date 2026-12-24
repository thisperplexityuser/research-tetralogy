/**
 * research-tetralogy — DeepSeek Harness plugin (0.2.0).
 *
 * Registers:
 *   - ctx.web search provider `smart-search`       (DSH's web_search tool)
 *   - ctx.web fetch provider  `smart-extract`      (DSH's web_fetch tool)
 *   - tool `web_extract`                            (multi-URL, same pipeline)
 *
 * API keys live in the DSH credential store (`ctx.credentials`) as
 * RST_<PROVIDER>_KEY_<n> references; legacy inline config keys remain as a
 * fallback. Pipeline order and parallel stages live in ordinary config.
 */

import { Config, snapshotOf } from './config.js'
import { createSearchProvider } from './search-provider.js'
import { createFetchProvider } from './fetch-provider.js'
import { registerWebExtractTool } from './tool.js'

export const name = 'research-tetralogy'
export const inject = ['web', 'tools']
export { Config }

export function apply(ctx, config) {
  const settings = () => snapshotOf(config)

  ctx.effect(
    () => ctx.web.registerSearchProvider(createSearchProvider({ ctx, settings })),
    'research-tetralogy: search provider',
  )
  ctx.effect(
    () => ctx.web.registerFetchProvider(createFetchProvider({ ctx, settings })),
    'research-tetralogy: fetch provider',
  )
  ctx.effect(
    () => registerWebExtractTool(ctx, settings),
    'research-tetralogy: web_extract tool',
  )

  console.log('[research-tetralogy] loaded: search=smart-search fetch=smart-extract tool=web_extract')
}
