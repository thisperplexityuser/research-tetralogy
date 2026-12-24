/**
 * Search adapter registry: provider id → async run(request, runtime).
 */

import { searchKeenable } from './keenable.js'
import { searchAnySearch } from './anysearch.js'
import { searchTavily } from './tavily.js'
import { searchExa } from './exa.js'
import { searchFirecrawl } from './firecrawl.js'
import { searchLinkup } from './linkup.js'
import { searchOutcrawl } from './outcrawl.js'
import { searchYoucom } from './youcom.js'
import { searchSerpapi } from './serpapi.js'
import { searchDdg, searchBing, searchYouFree, searchKeenableMcp, searchExaMcp } from './keyless.js'

export const SEARCH_ADAPTERS = {
  keenable: searchKeenable,
  anysearch: searchAnySearch,
  tavily: searchTavily,
  exa: searchExa,
  firecrawl: searchFirecrawl,
  linkup: searchLinkup,
  outcrawl: searchOutcrawl,
  youcom: searchYoucom,
  serpapi: searchSerpapi,
  ddg: searchDdg,
  bing: searchBing,
  'you-free': searchYouFree,
  'keenable-mcp': searchKeenableMcp,
  'exa-mcp': searchExaMcp,
}
