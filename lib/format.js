/**
 * Format the successful providers of one fetch stage into the text the agent
 * sees. Every successful provider gets its own section, with freshness info.
 */

function freshnessLabel(result) {
  if (result.provisional) return 'provisional, may come from the vendor index/cache'
  if (!result.fresh) return 'snapshot, not a live page'
  return 'live'
}

export function formatExtractResults(results, { maxTotalChars = 100_000, maxPerProvider = 100_000 } = {}) {
  const count = results.length
  const perProviderLimit = Math.max(
    500,
    Math.min(maxPerProvider, Math.floor(maxTotalChars / Math.max(1, count))),
  )
  const providers = results.map((r) => r.provider)
  const freshness = results.some((r) => r.value.provisional || !r.value.fresh)
    ? 'mixed/live-or-cached'
    : 'live'
  const sections = []
  let truncated = false

  for (const { provider, value } of results) {
    let content = String(value.content ?? '')
    if (content.length > perProviderLimit) {
      content = content.slice(0, perProviderLimit)
      truncated = true
    }
    const meta = [`provider: ${provider}`, `freshness: ${freshnessLabel(value)}`]
    if (value.extra?.snapshot) meta.push(`snapshot: ${value.extra.snapshot}`)
    if (value.finalUrl) meta.push(`final-url: ${value.finalUrl}`)
    const title = value.title ? `\nTitle: ${value.title}` : ''
    sections.push(`## ${provider}${title}\n_${meta.join(' | ')}_\n\n${content}`)
  }

  const header = `[smart-extract providers=${providers.join(', ')} | freshness=${freshness}]`
  return {
    text: `${header}\n\n${sections.join('\n\n---\n\n')}`,
    truncated,
    providers,
    perProviderLimit,
  }
}
