# research-tetralogy

A DeepSeek Harness host plugin that gives DSH the same research plumbing Hermes uses:
a Tavily-backed `web_search` and a five-layer **smart-extract** fetch chain.

## Where are the API-key settings?

Open **Plugins** (left sidebar) -> **Installed**. Under the built-in plugin
settings list you will see a **Research Tetralogy** card ("Tavily / Exa /
Firecrawl API keys and CDP settings"). Open it and enter:

- **Tavily API key**
- **Exa API key**
- **Firecrawl API key**
- **Chrome CDP URL**

then click **Save keys**. The same form is also reachable from the bundle
page: Installed plugins -> research-tetralogy -> Components -> research-tetralogy
(the row button at the bottom of that page).



## What it registers

- `ctx.web` **search provider** id `tavily` — DSH's `web_search` tool calls it.
- `ctx.web` **fetch provider** id `smart-extract` — DSH's `web_fetch` tool calls it.
- A new model tool **`web_extract(urls[], max_chars?)`** — up to 6 URLs per call,
  own 240 s timeout budget, per-URL layer/freshness annotation.

The bundle patch also pins the web seam to these providers
(`searchProvider: tavily`, `fetchProvider: smart-extract`); the official
**Plugins -> Web search and fetch** settings page can change the selection later.

## The five layers (smart-extract)

| layer | what it is |
|---|---|
| `http-fetcher` | local Node fetch with browser-shaped headers, 25 s, no browser |
| `tavily` | Tavily `/extract`, tries from Tavily's own egress IP |
| `chrome-cdp` | headless Chrome over CDP at `cdpUrl` (default `http://127.0.0.1:9222`) |
| `exa` | Exa `/contents` (index/cache — marked provisional unless Firecrawl confirms live) |
| `firecrawl` | Firecrawl `/v2/scrape` live render |
| `wayback` / `archive-today` | dated snapshot, last resort |

Cause-aware order: a *blocked* stage 1 (4xx / challenge text) goes to Tavily; an
*empty* stage 1 (HTTP 200, JS shell) skips Tavily and goes to Chrome. After
Tavily fails, Chrome and Exa run in parallel; Chrome wins; Exa wins only as a
provisional copy after Firecrawl fails. Archive runs when everything else failed.
Every accepted payload passes the shared gate: no challenge marker in the first
4000 chars, status < 400 when a status exists, at least 50 chars of text.

## Settings (API keys)

**Plugins -> Installed -> Research Tetralogy** opens the settings card directly.
Alternatively open the `research-tetralogy` bundle and click its
`research-tetralogy` row (under Components). The card has three write-only fields:

- **Tavily API key** — required (web_search + extraction layer 2)
- **Exa API key** — optional (layer 4)
- **Firecrawl API key** — optional (layer 4 live render)

and **Chrome CDP URL** (default `http://127.0.0.1:9222`). Secret values are
redacted from form responses; leave a field blank to keep the stored key.
The row's config is persisted in the active profile's `cordis.patch.yml`.

## Install

```sh
dsh plugin --profile <name> add github:thisperplexityuser/research-tetralogy
# then restart the DSH host (e.g. systemctl --user restart <unit> / systemctl restart dsh-web)
```

Or the local-link way:
`"research-tetralogy": "link:/absolute/path/to/research-tetralogy"` in the
profile's `package.json` dependencies + `"research-tetralogy"` in
`dsh.profile.bundles`, `pnpm install` in the profile dir, restart.

## Requirements

- Node >= 22 (global `fetch`, `WebSocket`, `AbortSignal.any`).
- No npm dependencies; no build step.
- For layer 3/4 (Chrome): a headless Chrome/Chromium listening on the CDP port.
  If none is running those two stages fail fast and the chain falls through to
  Exa -> Firecrawl -> archive; layers 1/2/4/5 work without Chrome.

## Layout

```
package.json            manifest: dsh.bundle.patch + dsh.client
cordis.patch.yml        row insert + web seam pins
lib/index.js            plugin entry: Config schema + apply
lib/search-provider.js  ctx.web search provider (tavily)
lib/fetch-provider.js   ctx.web fetch provider (smart-extract)
lib/tool.js             web_extract tool via @deepseek-ai/dsh-tools defineTool
lib/extract.js          the five-layer orchestration
lib/cdp.js              dependency-free CDP client (global WebSocket)
lib/tavily.js           Tavily /search and /extract
lib/gate.js             shared acceptance gate + block markers
lib/html.js             html -> text, title, entity decoding
lib/http.js             timeout/sleep helpers, capped body read
client/index.js         Plugins page row card (write-only key fields)
```

## Chrome CDP service (what runs on the Finland server)

Chrome 159 is installed at `/usr/bin/google-chrome-stable` and runs as the
`dsh` user under `chrome-cdp.service`, listening on `127.0.0.1:9222`:

```ini
[Unit]
Description=Headless Chrome CDP (research-tetralogy smart-extract layer 3/4)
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

Verify: `curl -s http://127.0.0.1:9222/json/version` and `ss -ltnp | grep 9222`.
