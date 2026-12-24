/**
 * Provider catalog for research-tetralogy.
 *
 * One entry per provider id. `sections` says which capability the provider can
 * serve (`search` / `fetch`); a provider listed in both sections shares one key
 * list (and one key-rotation state). `keyRef` is the credential-store prefix;
 * keys are stored as `<keyRef>_1` … `<keyRef>_<MAX_KEYS_PER_PROVIDER>` in the
 * DSH credential store (`$DSH_HOME/.credentials.yaml`), never in plugin config.
 *
 * `keyless` providers need no credential. `optionalKey` providers run without
 * a key when none is configured, and use a key (with rotation) when one is.
 */

export const MAX_KEYS_PER_PROVIDER = 10

export const PROVIDERS = {
  /* ------------------------------------------------------------- search */
  keenable: {
    title: 'Keenable',
    sections: ['search', 'fetch'],
    keyRef: 'RST_KEENABLE_KEY',
    description: 'Keenable Search + Fetch API. 100k free requests/month with a key.',
    signup: 'https://app.keenable.ai/signup',
  },
  anysearch: {
    title: 'AnySearch',
    sections: ['search', 'fetch'],
    keyRef: 'RST_ANYSEARCH_KEY',
    description: 'AnySearch search + extract API. 1,000 free calls/day.',
    signup: 'https://anysearch.com',
  },
  tavily: {
    title: 'Tavily',
    sections: ['search', 'fetch'],
    keyRef: 'RST_TAVILY_KEY',
    legacy: 'tavilyApiKey',
    description: 'Tavily search + extract API. 1,000 credits/month.',
    signup: 'https://app.tavily.com/home',
  },
  exa: {
    title: 'Exa',
    sections: ['search', 'fetch'],
    keyRef: 'RST_EXA_KEY',
    legacy: 'exaApiKey',
    description: 'Exa semantic search + contents API. $10 monthly credit.',
    signup: 'https://dashboard.exa.ai/api-keys',
  },
  firecrawl: {
    title: 'Firecrawl',
    sections: ['search', 'fetch'],
    keyRef: 'RST_FIRECRAWL_KEY',
    legacy: 'firecrawlApiKey',
    description: 'Firecrawl search + scrape API. 1,000 credits/month.',
    signup: 'https://firecrawl.dev',
  },
  linkup: {
    title: 'Linkup',
    sections: ['search', 'fetch'],
    keyRef: 'RST_LINKUP_KEY',
    description: 'Linkup search + fetch API. $20 monthly credit (work/university email).',
    signup: 'https://linkup.so',
  },
  outcrawl: {
    title: 'Outcrawl',
    sections: ['search', 'fetch'],
    keyRef: 'RST_OUTCRAWL_KEY',
    description: 'Outcrawl search + scrape API. 1,000 credits/month.',
    signup: 'https://outcrawl.ai',
  },
  youcom: {
    title: 'You.com',
    sections: ['search', 'fetch'],
    keyRef: 'RST_YOUCOM_KEY',
    description: 'You.com search + contents API. $100 signup credit (expires in 60 days).',
    signup: 'https://you.com/platform/api-keys',
  },
  serpapi: {
    title: 'SerpApi',
    sections: ['search'],
    keyRef: 'RST_SERPAPI_KEY',
    description: 'SerpApi Google results. 250 searches/month (small backup).',
    signup: 'https://serpapi.com/users/sign_up',
  },
  ddg: {
    title: 'DuckDuckGo (keyless)',
    sections: ['search'],
    keyless: true,
    description: 'Keyless DuckDuckGo HTML results. Last-resort search; datacenter IPs may be throttled.',
  },
  bing: {
    title: 'Bing (keyless)',
    sections: ['search'],
    keyless: true,
    description: 'Keyless Bing HTML results. Last-resort search; datacenter IPs may be throttled.',
  },
  'you-free': {
    title: 'You.com (keyless)',
    sections: ['search'],
    keyless: true,
    description: 'Keyless You.com search endpoint (small daily allowance).',
  },
  'keenable-mcp': {
    title: 'Keenable anonymous MCP',
    sections: ['search'],
    keyless: true,
    description: 'Keenable anonymous MCP search; rate-limited, no key.',
  },
  'exa-mcp': {
    title: 'Exa anonymous MCP',
    sections: ['search'],
    keyless: true,
    description: 'Exa anonymous MCP search; rate-limited, no key.',
  },

  /* -------------------------------------------------------------- fetch */
  zenrows: {
    title: 'ZenRows',
    sections: ['fetch'],
    keyRef: 'RST_ZENROWS_KEY',
    description: 'ZenRows Fetch API. 5,000 credits/month; JS render 5, premium proxy 10, both 25.',
    signup: 'https://www.zenrows.com',
  },
  scrapingant: {
    title: 'ScrapingAnt',
    sections: ['fetch'],
    keyRef: 'RST_SCRAPINGANT_KEY',
    description: 'ScrapingAnt /v2/general. 10,000 credits/month; Chrome render costs 10/page.',
    signup: 'https://scrapingant.com',
  },
  scrapfly: {
    title: 'Scrapfly',
    sections: ['fetch'],
    keyRef: 'RST_SCRAPFLY_KEY',
    description: 'Scrapfly scrape API. 1,000 credits/month (optional).',
    signup: 'https://scrapfly.io',
  },
  scraperapi: {
    title: 'ScraperAPI',
    sections: ['fetch'],
    keyRef: 'RST_SCRAPERAPI_KEY',
    description: 'ScraperAPI proxy fetcher. 1,000 credits/month (optional; render costs more).',
    signup: 'https://www.scraperapi.com',
  },
  jina: {
    title: 'Jina Reader',
    sections: ['fetch'],
    keyRef: 'RST_JINA_KEY',
    optionalKey: true,
    description: 'Jina Reader. 10M one-time tokens with a key; keyless 20 requests/minute. Good for PDFs.',
    signup: 'https://jina.ai',
  },
  direct: {
    title: 'Direct HTTP fetch (keyless)',
    sections: ['fetch'],
    keyless: true,
    description: 'Local Node fetch with browser-shaped headers. No browser, no quota; datacenter IPs may be blocked.',
  },
  chrome: {
    title: 'Chrome CDP (keyless)',
    sections: ['fetch'],
    keyless: true,
    description: 'Headless Chrome through CDP at cdpUrl. Handles JS pages; uses no quota.',
  },
  archive: {
    title: 'Wayback / archive.today (keyless)',
    sections: ['fetch'],
    keyless: true,
    description: 'Dated snapshot as a last resort; content is not live.',
  },
}

export const DEFAULT_SEARCH_STAGES = [
  { providers: ['keenable'] },
  { providers: ['anysearch'] },
  { providers: ['tavily'] },
  { providers: ['exa'] },
  { providers: ['firecrawl'] },
  { providers: ['linkup'] },
  { providers: ['outcrawl'] },
  { providers: ['youcom'] },
  { providers: ['serpapi'] },
  { providers: ['ddg', 'bing', 'you-free', 'keenable-mcp', 'exa-mcp'] },
]

export const DEFAULT_FETCH_STAGES = [
  { providers: ['keenable'] },
  { providers: ['anysearch'] },
  { providers: ['firecrawl'] },
  { providers: ['tavily'] },
  { providers: ['zenrows'] },
  { providers: ['scrapingant'] },
  { providers: ['linkup'] },
  { providers: ['exa'] },
  { providers: ['outcrawl'] },
  { providers: ['scrapfly'] },
  { providers: ['scraperapi'] },
  { providers: ['jina'] },
  { providers: ['youcom'] },
  { providers: ['direct'] },
  { providers: ['chrome'] },
  { providers: ['archive'] },
]

export function cloneStages(stages) {
  return (stages ?? []).map((s) => ({ providers: Array.isArray(s?.providers) ? [...s.providers] : [] }))
}

export function providersForSection(section) {
  return Object.entries(PROVIDERS)
    .filter(([, meta]) => meta.sections.includes(section))
    .map(([id]) => id)
}

export function keyRefNames(id) {
  const meta = PROVIDERS[id]
  if (!meta?.keyRef) return []
  return Array.from({ length: MAX_KEYS_PER_PROVIDER }, (_, i) => `${meta.keyRef}_${i + 1}`)
}

export function titleOf(id) {
  return PROVIDERS[id]?.title ?? id
}
