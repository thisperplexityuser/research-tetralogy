# research-tetralogy

A DeepSeek Harness host plugin that gives DSH two configurable research
pipelines:

- **Web search** — `smart-search`, the search provider behind DSH's
  `web_search` tool.
- **Web reading** — `smart-extract`, the fetch provider behind DSH's
  `web_fetch` tool, plus the multi-URL `web_extract` model tool.

Both pipelines are ordered lists of **stages**. Providers inside one stage run
in parallel; the first stage that produces at least one valid result wins, and
**every** successful provider result from that stage is returned. A provider
that is not in any stage is disabled. Provider order, parallel groups, and
enable/disable are ordinary plugin configuration; API keys are stored in the
DSH credential store, never in plugin configuration.

## Install

One command from a profile (DSH adds the new bundle to the profile selection
and activates it when HMR is on):

```sh
dsh plugin --profile <profile> add github:thisperplexityuser/research-tetralogy
```

Then restart the profile if your profile has no HMR. The same spec can be
installed from **Plugins** → **Add plugin**. The bundle patch pins the web seam
to `searchProvider: smart-search` and `fetchProvider: smart-extract`.

Update later with:

```sh
dsh plugin --profile <profile> add github:thisperplexityuser/research-tetralogy#<commit>
```

or from the **Plugins** page. The plugin has no npm runtime dependencies and
no build step; it needs Node >= 22. `engines.dsh` is `^0.3.0-rc.4`.

## Settings card

Open **Plugins** → **Installed** → **Research tetralogy**. The card has two
parts:

1. **Web search** and **Web reading** pipeline editors.
   - Each stage is a card with provider chips. Add a provider from the menu,
     remove a chip to disable it, move a stage up/down, remove a stage, add a
     new stage, or reset the pipeline to defaults.
   - Providers in the same stage run in parallel.
   - **Save pipelines** writes `searchStages` / `fetchStages` to the plugin
     config.
2. **API keys** per provider.
   - Expand a provider and paste a key. It is stored in the next free
     `RST_<PROVIDER>_KEY_<n>` reference (up to 10 keys per provider, so one
     provider can use several accounts).
   - Stored values are never shown. Remove a key to free its slot.
   - Shared providers (Keenable, AnySearch, Tavily, Exa, Firecrawl, Linkup,
     Outcrawl, You.com) use one key list in both sections.
   - Keys are written through `ctx.remote.credentials` into the DSH credential
     store (`$DSH_HOME/.credentials.yaml`). They are not in
     `cordis.patch.yml` and not in this repository.

If one key returns a quota, rate-limit, or auth error, the key is cooled down
(24 h by default) and the next key for that provider is tried automatically.
All keys cooling down → the provider is skipped and the next stage runs.

## Default stages

**Web search**

```json
[
  { "providers": ["keenable"] },
  { "providers": ["anysearch"] },
  { "providers": ["tavily"] },
  { "providers": ["exa"] },
  { "providers": ["firecrawl"] },
  { "providers": ["linkup"] },
  { "providers": ["outcrawl"] },
  { "providers": ["youcom"] },
  { "providers": ["serpapi"] },
  { "providers": ["ddg", "bing", "you-free", "keenable-mcp", "exa-mcp"] }
]
```

**Web reading**

```json
[
  { "providers": ["keenable"] },
  { "providers": ["anysearch"] },
  { "providers": ["firecrawl"] },
  { "providers": ["tavily"] },
  { "providers": ["zenrows"] },
  { "providers": ["scrapingant"] },
  { "providers": ["linkup"] },
  { "providers": ["exa"] },
  { "providers": ["outcrawl"] },
  { "providers": ["scrapfly"] },
  { "providers": ["scraperapi"] },
  { "providers": ["jina"] },
  { "providers": ["youcom"] },
  { "providers": ["direct"] },
  { "providers": ["chrome"] },
  { "providers": ["archive"] }
]
```

API-key providers are first; keyless direct HTTP, headless Chrome CDP and
Wayback/archive.today are last, matching the decision that the browser/tool
method is the final fallback. The last search stage groups five keyless search
engines in parallel. A keyed provider with no key configured fails fast
(`missing_key`) and the next stage runs. `jina` is optional-key: it runs
keyless at 20 requests/minute when no key is configured.

Example override in a profile patch:

```yaml
- id: research-tetralogy
  config:
    searchStages:
      - providers: [tavily, exa]
      - providers: [keenable, anysearch]
      - providers: [ddg, bing]
    fetchStages:
      - providers: [firecrawl, zenrows]
      - providers: [direct, chrome]
```

The config schema keeps the old `tavilyApiKey` / `exaApiKey` /
`firecrawlApiKey` fields. They are used only when no credential-store key is
configured for that provider, so an existing profile keeps working. Adding a
key in the card (or migrating it to `RST_*` references) supersedes the inline
key; the inline key can then be removed from `cordis.patch.yml`.

## Provider table and free tiers

The table records the free tiers that were checked when the plugin was
written. Prices and quotas change; verify on each provider's pricing page.

### Web search

| id | key? | free tier | endpoint |
|---|---|---|---|
| `keenable` | yes | 100,000 requests/month | `POST https://api.keenable.ai/v1/search` (`x-api-key`) |
| `anysearch` | yes | 1,000 calls/day | `POST https://api.anysearch.com/v1/search` (Bearer) |
| `tavily` | yes | 1,000 credits/month | `POST https://api.tavily.com/search` (Bearer) |
| `exa` | yes | $10 credit/month | `POST https://api.exa.ai/search` (`x-api-key`) |
| `firecrawl` | yes | 1,000 credits/month | `POST https://api.firecrawl.dev/v2/search` (Bearer) |
| `linkup` | yes | $20 credit/month (work/university email) | `POST https://api.linkup.so/v1/search` (Bearer) |
| `outcrawl` | yes | 1,000 credits/month | `POST https://api.outcrawl.ai/v1/search` (Bearer) |
| `youcom` | yes | $100 signup credit (60 days) | `GET https://ydc-index.io/v1/search` (`X-API-Key`) |
| `serpapi` | yes | 250 searches/month | `GET https://serpapi.com/search.json` |
| `ddg` | no | none | `https://html.duckduckgo.com/html/?q=` |
| `bing` | no | none | `https://www.bing.com/search?q=` |
| `you-free` | no | small daily allowance | `GET https://api.you.com/v1/agents/search` |
| `keenable-mcp` | no | anonymous rate limit | `POST https://api.keenable.ai/mcp` |
| `exa-mcp` | no | anonymous rate limit | `https://mcp.exa.ai/mcp` |

### Web reading

| id | key? | free tier | endpoint |
|---|---|---|---|
| `keenable` | shared | 100,000/month | `POST https://api.keenable.ai/v1/fetch` |
| `anysearch` | shared | 1,000/day | `POST https://api.anysearch.com/v1/extract` |
| `firecrawl` | shared | 1,000/month | `POST https://api.firecrawl.dev/v2/scrape` |
| `tavily` | shared | 1,000/month | `POST https://api.tavily.com/extract` |
| `zenrows` | yes | 5,000 credits/month (JS 5, premium 10, both 25) | `GET https://api.zenrows.com/v1/` |
| `scrapingant` | yes | 10,000 credits/month (browser 10/page) | `GET https://api.scrapingant.com/v2/general` |
| `linkup` | shared | $20/month | `POST https://api.linkup.so/v1/fetch` |
| `exa` | shared | $10/month (provisional index copy) | `POST https://api.exa.ai/contents` |
| `outcrawl` | shared | 1,000/month | `POST https://api.outcrawl.ai/v1/scrape` |
| `scrapfly` | yes | 1,000 credits/month (optional) | `POST https://api.scrapfly.io/scrape` |
| `scraperapi` | yes | 1,000 credits/month (optional; render costs more) | `GET https://api.scraperapi.com/` |
| `jina` | optional | 10M one-time tokens; keyless 20/min | `GET https://r.jina.ai/<url>` |
| `youcom` | shared | $100 signup credit | `POST https://ydc-index.io/v1/contents` |
| `direct` | no | none | local Node fetch |
| `chrome` | no | none | headless Chrome over CDP (default `http://127.0.0.1:9222`) |
| `archive` | no | none | Wayback + archive.today |

Sign-up pages are shown in each provider's expanded key panel, and are listed
in `lib/catalog.js`.

Every fetch answer passes the shared gate: no anti-bot challenge marker in the
first 4,000 characters, HTTP status < 400 when a status exists, and at least 50
characters of readable text. Exa answers and archived snapshots are labelled
`provisional` / `snapshot, not a live page`; the plugin never presents them as
live.

### Multiple accounts

Using several accounts for one provider can violate that provider's terms of
service (some providers explicitly allow only one account). Check the
provider's terms before adding more than one key. The plugin supports up to 10
key slots per provider, but support in code is not permission from the
provider.

## Credential references

Each key is stored in the DSH credential store under a POSIX-style reference:

```
RST_KEENABLE_KEY_1 … RST_KEENABLE_KEY_10
RST_ANYSEARCH_KEY_1 …
RST_TAVILY_KEY_1 …
RST_EXA_KEY_1 …
RST_FIRECRAWL_KEY_1 …
RST_LINKUP_KEY_1 …
RST_OUTCRAWL_KEY_1 …
RST_YOUCOM_KEY_1 …
RST_SERPAPI_KEY_1 …
RST_ZENROWS_KEY_1 …
RST_SCRAPINGANT_KEY_1 …
RST_SCRAPFLY_KEY_1 …
RST_SCRAPERAPI_KEY_1 …
RST_JINA_KEY_1 …
```

The Host resolves them per operation with `ctx.credentials.resolve()`; changes
take effect on the next search/fetch without a restart. The settings card uses
`ctx.remote.credentials.describe/set/unset` so values never reach the browser.

## Tool and provider contracts

- `smart-search` implements `ctx.web` `WebSearchProvider` and returns merged
  `sources` + per-provider `content` from the winning stage.
- `smart-extract` implements `ctx.web` `WebFetchProvider`. Its text body contains
  one section per successful provider with provider id, title, freshness and
  final URL, plus a header line naming the providers.
- `web_extract(urls[], max_chars?)` accepts 1–6 URLs, has a 240 s budget, and
  runs the same fetch pipeline for each URL. The per-URL character budget is
  split across the successful providers so all results fit.

## Tests

```sh
npm test
```

Unit tests use Node's test runner with mocked `fetch`; no network or API key is
needed. `test/live.mjs` is an optional live smoke test:

```sh
node test/live.mjs            # uses keys already configured in the running profile
```

It prints provider, latency, result count, and error reason; it never prints a
key.

## Layout

```
package.json              manifest, dsh bundle/client, engines.dsh
cordis.patch.yml          insert row + pin web.searchProvider/fetchProvider
locale/en.json, fa.json   display metadata
icon.svg                  plugin icon
lib/index.js              Config + apply + provider/tool registration
lib/catalog.js            provider catalog, key refs, default stages
lib/config.js             Config schema + settings snapshot
lib/credentials.js        resolve RST_* keys + legacy config fallback
lib/keyring.js            key rotation + cooldown state (hashed keys)
lib/operation.js          per-operation key cache + withKeys()
lib/pipeline.js           ordered stages, parallel stage, first-success stop
lib/errors.js             ProviderError + HTTP/error classification
lib/search-provider.js    smart-search
lib/fetch-provider.js     smart-extract
lib/extract.js            one-URL fetch pipeline + formatting
lib/format.js             combined provider section text
lib/tool.js               web_extract tool (plain tool definition)
lib/providers/common.js   HTTP/JSON/source helpers
lib/providers/search/*    search adapters
lib/providers/fetch/*     fetch adapters
lib/gate.js,html.js,http.js,cdp.js,tavily.js  shared helpers
client/index.js           Plugins page card (pipelines + key manager)
test/unit.mjs             mocked unit tests
test/live.mjs             optional live smoke
```

## Chrome CDP service

The `chrome` fetch stage uses a headless Chrome listening on CDP
(`cdpUrl`, default `http://127.0.0.1:9222`). If none is running, that stage
fails fast and the pipeline continues to `archive`. Layers that do not need
Chrome work without it.

Example unit for a server with Chrome 159 installed at
`/usr/bin/google-chrome-stable`:

```ini
[Unit]
Description=Headless Chrome CDP (research-tetralogy fetch stage)
After=network.target

[Service]
Type=simple
User=dsh
Group=dsh
Environment=HOME=/home/dsh
ExecStart=/usr/bin/google-chrome-stable --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 --remote-allow-origins=* --user-data-dir=/home/dsh/.chrome-cdp --window-size=1280,900 --no-first-run --no-default-browser-check --disable-background-networking --disable-component-update --disable-sync --mute-audio about:blank
Restart=on-failure
RestartSec=5
MemoryMax=1G

[Install]
WantedBy=multi-user.target
```

Verify with `curl -s http://127.0.0.1:9222/json/version`.
