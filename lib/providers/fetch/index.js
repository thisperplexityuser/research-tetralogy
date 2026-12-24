/**
 * Fetch adapter registry: provider id → async run(request, runtime).
 */

import { fetchKeenable } from './keenable.js'
import { fetchAnySearch } from './anysearch.js'
import { fetchFirecrawl } from './firecrawl.js'
import { fetchTavily } from './tavily.js'
import { fetchExa } from './exa.js'
import { fetchLinkup } from './linkup.js'
import { fetchOutcrawl } from './outcrawl.js'
import { fetchZenrows } from './zenrows.js'
import { fetchScrapingAnt } from './scrapingant.js'
import { fetchScrapfly } from './scrapfly.js'
import { fetchScraperApi } from './scraperapi.js'
import { fetchJina } from './jina.js'
import { fetchYoucom } from './youcom.js'
import { fetchDirect } from './direct.js'
import { fetchChrome } from './chrome.js'
import { fetchArchive } from './archive.js'

export const FETCH_ADAPTERS = {
  keenable: fetchKeenable,
  anysearch: fetchAnySearch,
  firecrawl: fetchFirecrawl,
  tavily: fetchTavily,
  exa: fetchExa,
  linkup: fetchLinkup,
  outcrawl: fetchOutcrawl,
  zenrows: fetchZenrows,
  scrapingant: fetchScrapingAnt,
  scrapfly: fetchScrapfly,
  scraperapi: fetchScraperApi,
  jina: fetchJina,
  youcom: fetchYoucom,
  direct: fetchDirect,
  chrome: fetchChrome,
  archive: fetchArchive,
}
