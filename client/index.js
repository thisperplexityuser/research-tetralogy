/**
 * research-tetralogy browser bundle (single file, loaded via __ModuleLoader__).
 *
 * Contributes the plugin's own card on the Plugins page:
 *   - two ordered-stage pipelines (Web search / Web reading) with add, remove,
 *     reorder, enable/disable and reset, saved through the config form;
 *   - a key manager per provider using ctx.remote.credentials: add a key to the
 *     next free slot, remove a key, never show a stored value.
 */

window.__ModuleLoader__.load({
  id: 'research-tetralogy',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const el = React.createElement
    const { useState, useEffect, useCallback } = React

    /* CATALOG_START */
    const CATALOG = [
      { "id": "keenable", "title": "Keenable", "sections": ["search", "fetch"], "keyRef": "RST_KEENABLE_KEY", "keyless": false, "optionalKey": false, "description": "Keenable Search + Fetch API. 100k free requests/month with a key.", "signup": "https://app.keenable.ai/signup" },
      { "id": "anysearch", "title": "AnySearch", "sections": ["search", "fetch"], "keyRef": "RST_ANYSEARCH_KEY", "keyless": false, "optionalKey": false, "description": "AnySearch search + extract API. 1,000 free calls/day.", "signup": "https://anysearch.com" },
      { "id": "tavily", "title": "Tavily", "sections": ["search", "fetch"], "keyRef": "RST_TAVILY_KEY", "keyless": false, "optionalKey": false, "description": "Tavily search + extract API. 1,000 credits/month.", "signup": "https://app.tavily.com/home" },
      { "id": "exa", "title": "Exa", "sections": ["search", "fetch"], "keyRef": "RST_EXA_KEY", "keyless": false, "optionalKey": false, "description": "Exa semantic search + contents API. $10 monthly credit.", "signup": "https://dashboard.exa.ai/api-keys" },
      { "id": "firecrawl", "title": "Firecrawl", "sections": ["search", "fetch"], "keyRef": "RST_FIRECRAWL_KEY", "keyless": false, "optionalKey": false, "description": "Firecrawl search + scrape API. 1,000 credits/month.", "signup": "https://firecrawl.dev" },
      { "id": "linkup", "title": "Linkup", "sections": ["search", "fetch"], "keyRef": "RST_LINKUP_KEY", "keyless": false, "optionalKey": false, "description": "Linkup search + fetch API. $20 monthly credit (work/university email).", "signup": "https://linkup.so" },
      { "id": "outcrawl", "title": "Outcrawl", "sections": ["search", "fetch"], "keyRef": "RST_OUTCRAWL_KEY", "keyless": false, "optionalKey": false, "description": "Outcrawl search + scrape API. 1,000 credits/month.", "signup": "https://outcrawl.ai" },
      { "id": "youcom", "title": "You.com", "sections": ["search", "fetch"], "keyRef": "RST_YOUCOM_KEY", "keyless": false, "optionalKey": false, "description": "You.com search + contents API. $100 signup credit (expires in 60 days).", "signup": "https://you.com/platform/api-keys" },
      { "id": "serpapi", "title": "SerpApi", "sections": ["search"], "keyRef": "RST_SERPAPI_KEY", "keyless": false, "optionalKey": false, "description": "SerpApi Google results. 250 searches/month (small backup).", "signup": "https://serpapi.com/users/sign_up" },
      { "id": "ddg", "title": "DuckDuckGo (keyless)", "sections": ["search"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Keyless DuckDuckGo HTML results. Last-resort search; datacenter IPs may be throttled.", "signup": null },
      { "id": "bing", "title": "Bing (keyless)", "sections": ["search"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Keyless Bing HTML results. Last-resort search; datacenter IPs may be throttled.", "signup": null },
      { "id": "you-free", "title": "You.com (keyless)", "sections": ["search"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Keyless You.com search endpoint (small daily allowance).", "signup": null },
      { "id": "keenable-mcp", "title": "Keenable anonymous MCP", "sections": ["search"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Keenable anonymous MCP search; rate-limited, no key.", "signup": null },
      { "id": "exa-mcp", "title": "Exa anonymous MCP", "sections": ["search"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Exa anonymous MCP search; rate-limited, no key.", "signup": null },
      { "id": "zenrows", "title": "ZenRows", "sections": ["fetch"], "keyRef": "RST_ZENROWS_KEY", "keyless": false, "optionalKey": false, "description": "ZenRows Fetch API. 5,000 credits/month; JS render 5, premium proxy 10, both 25.", "signup": "https://www.zenrows.com" },
      { "id": "scrapingant", "title": "ScrapingAnt", "sections": ["fetch"], "keyRef": "RST_SCRAPINGANT_KEY", "keyless": false, "optionalKey": false, "description": "ScrapingAnt /v2/general. 10,000 credits/month; Chrome render costs 10/page.", "signup": "https://scrapingant.com" },
      { "id": "scrapfly", "title": "Scrapfly", "sections": ["fetch"], "keyRef": "RST_SCRAPFLY_KEY", "keyless": false, "optionalKey": false, "description": "Scrapfly scrape API. 1,000 credits/month (optional).", "signup": "https://scrapfly.io" },
      { "id": "scraperapi", "title": "ScraperAPI", "sections": ["fetch"], "keyRef": "RST_SCRAPERAPI_KEY", "keyless": false, "optionalKey": false, "description": "ScraperAPI proxy fetcher. 1,000 credits/month (optional; render costs more).", "signup": "https://www.scraperapi.com" },
      { "id": "jina", "title": "Jina Reader", "sections": ["fetch"], "keyRef": "RST_JINA_KEY", "keyless": false, "optionalKey": true, "description": "Jina Reader. 10M one-time tokens with a key; keyless 20 requests/minute. Good for PDFs.", "signup": "https://jina.ai" },
      { "id": "direct", "title": "Direct HTTP fetch (keyless)", "sections": ["fetch"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Local Node fetch with browser-shaped headers. No browser, no quota; datacenter IPs may be blocked.", "signup": null },
      { "id": "chrome", "title": "Chrome CDP (keyless)", "sections": ["fetch"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Headless Chrome through CDP at cdpUrl. Handles JS pages; uses no quota.", "signup": null },
      { "id": "archive", "title": "Wayback / archive.today (keyless)", "sections": ["fetch"], "keyRef": null, "keyless": true, "optionalKey": false, "description": "Dated snapshot as a last resort; content is not live.", "signup": null }
    ]
    const DEFAULT_STAGES = {
      "search": [
        { "providers": ["keenable"] }, { "providers": ["anysearch"] }, { "providers": ["tavily"] },
        { "providers": ["exa"] }, { "providers": ["firecrawl"] }, { "providers": ["linkup"] },
        { "providers": ["outcrawl"] }, { "providers": ["youcom"] }, { "providers": ["serpapi"] },
        { "providers": ["ddg", "bing", "you-free", "keenable-mcp", "exa-mcp"] }
      ],
      "fetch": [
        { "providers": ["keenable"] }, { "providers": ["anysearch"] }, { "providers": ["firecrawl"] },
        { "providers": ["tavily"] }, { "providers": ["zenrows"] }, { "providers": ["scrapingant"] },
        { "providers": ["linkup"] }, { "providers": ["exa"] }, { "providers": ["outcrawl"] },
        { "providers": ["scrapfly"] }, { "providers": ["scraperapi"] }, { "providers": ["jina"] },
        { "providers": ["youcom"] }, { "providers": ["direct"] }, { "providers": ["chrome"] },
        { "providers": ["archive"] }
      ]
    }
    /* CATALOG_END */

    const MAX_KEYS = 10

    let creds = null

    const byId = (id) => CATALOG.find((p) => p.id === id)
    const titleOf = (id) => (byId(id) ? byId(id).title : id)
    const providersFor = (section) => CATALOG.filter((p) => p.sections.includes(section))

    const inputStyle = {
      width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: 6,
      border: '1px solid var(--dsw-alias-border-l, #888)', background: 'transparent',
      color: 'inherit', font: 'inherit', fontSize: 12, textAlign: 'start',
    }
    const selectStyle = { ...inputStyle, width: 'auto', minWidth: 220 }
    const labelStyle = { display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }
    const hintStyle = { fontSize: 11, opacity: 0.68, lineHeight: 1.5 }
    const buttonStyle = {
      padding: '4px 9px', borderRadius: 6, border: '1px solid var(--dsw-alias-border-l, #888)',
      background: 'transparent', color: 'inherit', cursor: 'pointer', font: 'inherit', fontSize: 12,
    }
    const chipStyle = {
      display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px', borderRadius: 999,
      border: '1px solid var(--dsw-alias-border-l, #888)', fontSize: 11,
    }
    const cardStyle = {
      border: '1px solid var(--dsw-alias-border-l, #888)', borderRadius: 8,
      padding: '8px 10px', marginBottom: 8,
    }
    const detailsStyle = { ...cardStyle, padding: '6px 10px' }
    const summaryStyle = { cursor: 'pointer', fontSize: 12, fontWeight: 600 }

    function cloneStages(stages) {
      return (Array.isArray(stages) ? stages : []).map((s) => ({ providers: [...(s?.providers ?? [])] }))
    }

    function normalizeDraft(stages, section) {
      if (!Array.isArray(stages)) return cloneStages(DEFAULT_STAGES[section])
      return cloneStages(stages)
        .map((s) => ({
          providers: s.providers.filter((id) => {
            const p = byId(id)
            return p && p.sections.includes(section)
          }),
        }))
        .filter((s) => s.providers.length > 0)
    }

    function cleanStages(stages, section) {
      return normalizeDraft(stages, section)
    }

    function usedIds(stages) {
      const set = new Set()
      for (const stage of stages) for (const id of stage.providers) set.add(id)
      return set
    }

    function addProvider(stages, stageIndex, id) {
      const exists = usedIds(stages).has(id)
      if (exists || !byId(id)) return stages
      return stages.map((s, i) => (i === stageIndex ? { providers: [...s.providers, id] } : s))
    }

    function removeProvider(stages, stageIndex, id) {
      return stages.map((s, i) => (i === stageIndex ? { providers: s.providers.filter((x) => x !== id) } : s))
    }

    function moveStage(stages, index, delta) {
      const target = index + delta
      if (target < 0 || target >= stages.length) return stages
      const next = [...stages]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    }

    function removeStage(stages, index) {
      return stages.filter((_, i) => i !== index)
    }

    function describeAll() {
      const refs = []
      for (const p of CATALOG) {
        if (!p.keyRef) continue
        for (let i = 1; i <= MAX_KEYS; i += 1) refs.push(`${p.keyRef}_${i}`)
      }
      const out = {}
      const run = async () => {
        for (let i = 0; i < refs.length; i += 64) {
          const res = await creds.describe(refs.slice(i, i + 64))
          if (!res || res.ok === false) {
            throw new Error((res && res.error && res.error.message) || 'credential describe failed')
          }
          Object.assign(out, res.value || {})
        }
        return out
      }
      return run()
    }

    function KeyDetails(props) {
      const { provider, info, refresh } = props
      const refs = provider.keyRef
        ? Array.from({ length: MAX_KEYS }, (_, i) => `${provider.keyRef}_${i + 1}`)
        : []
      const slots = refs.map((ref, i) => ({ ref, index: i + 1, configured: Boolean(info && info[ref] && info[ref].configured) }))
      const configured = slots.filter((s) => s.configured)
      const next = slots.find((s) => !s.configured)
      const [draft, setDraft] = useState('')
      const [busy, setBusy] = useState(false)
      const [note, setNote] = useState(null)

      const sharedNote = provider.sections.length === 2 ? ' · shared by Web search and Web reading' : ''
      const countLabel = provider.keyless
        ? 'no key needed'
        : provider.optionalKey
          ? `${configured.length} key(s), optional`
          : `${configured.length}/${MAX_KEYS} key(s)`

      const addKey = async () => {
        const value = String(draft || '').trim()
        if (!value || !next || !creds) return
        setBusy(true)
        setNote(null)
        try {
          const stored = await creds.set(next.ref, value)
          if (stored && stored.ok === false) {
            throw new Error((stored.error && stored.error.message) || 'the Host refused the key')
          }
          setDraft('')
          await refresh()
          setNote({ kind: 'ok', text: `Stored in key slot ${next.index}. The value is never shown again.` })
        } catch (err) {
          setNote({ kind: 'err', text: 'Add failed: ' + String(err && err.message ? err.message : err) })
        } finally {
          setBusy(false)
        }
      }

      const removeKey = async (slot) => {
        if (!creds) return
        setBusy(true)
        setNote(null)
        try {
          const removed = await creds.unset(slot.ref)
          if (removed && removed.ok === false) {
            throw new Error((removed.error && removed.error.message) || 'the Host refused the removal')
          }
          await refresh()
          setNote({ kind: 'ok', text: `Removed key slot ${slot.index}.` })
        } catch (err) {
          setNote({ kind: 'err', text: 'Remove failed: ' + String(err && err.message ? err.message : err) })
        } finally {
          setBusy(false)
        }
      }

      const keyRows = configured.map((slot) =>
        el('div', { key: slot.ref, style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 } },
          el('span', { style: { flex: 1 } }, `Key slot ${slot.index} — configured`),
          el('button', { type: 'button', style: buttonStyle, disabled: busy, onClick: () => removeKey(slot) }, 'Remove')))

      const keyBlock = provider.keyless
        ? el('div', { style: hintStyle }, 'This provider needs no API key.')
        : el('div', null,
            provider.optionalKey
              ? el('div', { style: { ...hintStyle, marginBottom: 6 } }, 'Works without a key (rate-limited); a key raises the limit.')
              : null,
            configured.length > 0
              ? el('div', { style: { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 } }, keyRows)
              : el('div', { style: { ...hintStyle, marginBottom: 6 } }, 'No key configured yet.'),
            el('div', { style: { display: 'flex', gap: 6, alignItems: 'center' } },
              el('input', {
                type: 'password', autoComplete: 'off', spellCheck: false, style: inputStyle,
                placeholder: next ? `Paste key for slot ${next.index}` : 'All 10 key slots are configured',
                value: draft, disabled: !creds || busy || !next,
                onChange: (e) => { setDraft(e.target.value); setNote(null) },
              }),
              el('button', {
                type: 'button', style: buttonStyle,
                disabled: !creds || busy || !next || !String(draft).trim(),
                onClick: addKey,
              }, busy ? 'Working...' : 'Add key')),
            el('div', { style: { ...hintStyle, marginTop: 5 } },
              creds
                ? 'Keys are write-only and stored in the DSH credential store, not in plugin config.'
                : 'Credential store is not available in this page.'),
            note
              ? el('div', {
                  style: {
                    fontSize: 11, marginTop: 5,
                    color: note.kind === 'err' ? 'var(--dsw-alias-state-error-primary, #c44)' : 'inherit',
                  },
                }, note.text)
              : null)

      const firstInfo = provider.keyRef && info ? info[`${provider.keyRef}_1`] : null
      const nonWritable = firstInfo && firstInfo.writable === false
        ? el('div', { style: { ...hintStyle, marginTop: 4 } }, 'The Host reports this credential reference is not writable.')
        : null

      return el('details', { style: detailsStyle },
        el('summary', { style: summaryStyle }, `${provider.title} — ${countLabel}${sharedNote}`),
        el('div', { style: { marginTop: 8 } },
          el('div', { style: { ...hintStyle, marginBottom: 6 } }, provider.description),
          provider.signup
            ? el('div', { style: { fontSize: 11, marginBottom: 6 } },
                el('a', {
                  href: provider.signup, target: '_blank', rel: 'noopener noreferrer',
                  style: { color: 'var(--dsw-alias-link, inherit)' },
                }, 'Sign up / get a key'))
            : null,
          keyBlock,
          nonWritable))
    }

    function PipelineSection(props) {
      const { section, title, stages, onChange, disabled } = props
      const candidates = providersFor(section)
      const used = usedIds(stages)
      const unused = candidates.filter((p) => !used.has(p.id))

      return el('section', { style: { marginBottom: 20 } },
        el('h4', { style: { margin: '0 0 4px', fontSize: 14, fontWeight: 600 } }, title),
        el('div', { style: { ...hintStyle, marginBottom: 8 } },
          'Stages run in order. Providers inside one stage run in parallel; the first stage with at least one success wins and every successful result from that stage is returned. Remove a provider to disable it.'),
        stages.map((stage, si) => el('div', { key: si, style: cardStyle },
          el('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
            el('strong', { style: { fontSize: 12, flex: 1 } }, `Stage ${si + 1}`),
            el('button', { type: 'button', style: buttonStyle, disabled: disabled || si === 0, onClick: () => onChange(moveStage(stages, si, -1)) }, '↑'),
            el('button', { type: 'button', style: buttonStyle, disabled: disabled || si === stages.length - 1, onClick: () => onChange(moveStage(stages, si, 1)) }, '↓'),
            el('button', { type: 'button', style: buttonStyle, disabled, onClick: () => onChange(removeStage(stages, si)) }, 'Remove stage')),
          stage.providers.length === 0
            ? el('div', { style: { ...hintStyle, marginBottom: 6 } }, 'Empty stage — add a provider below.')
            : el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 } },
                stage.providers.map((id) => el('span', { key: id, style: chipStyle },
                  titleOf(id),
                  el('button', {
                    type: 'button', title: 'Remove from pipeline', disabled,
                    style: { border: 'none', background: 'transparent', color: 'inherit', cursor: disabled ? 'default' : 'pointer', padding: 0, fontSize: 12 },
                    onClick: () => onChange(removeProvider(stages, si, id)),
                  }, '×')))),
          el('select', {
            style: selectStyle, disabled: disabled || unused.length === 0, value: '',
            onChange: (e) => {
              const id = e.target.value
              if (id) onChange(addProvider(stages, si, id))
            },
          },
            el('option', { value: '' }, unused.length ? 'Add provider to this stage...' : 'All providers are placed'),
            unused.map((p) => el('option', { key: p.id, value: p.id }, p.title))))),
        el('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
          el('button', { type: 'button', style: buttonStyle, disabled, onClick: () => onChange([...stages, { providers: [] }]) }, '+ Add stage'),
          el('button', { type: 'button', style: buttonStyle, disabled, onClick: () => onChange(cloneStages(DEFAULT_STAGES[section])) }, 'Reset this pipeline to defaults'),
          unused.length > 0
            ? el('span', { style: hintStyle }, 'Disabled: ' + unused.map((p) => p.title).join(', '))
            : el('span', { style: hintStyle }, 'All providers are enabled.')))
    }

    function ResearchCard(props) {
      const { view, form } = props
      const snap = form ? form.state : null
      const ready = Boolean(form && snap && snap.status === 'ready')
      const value = (snap && snap.value) || {}
      const revision = snap ? snap.revision : undefined
      const writable = snap ? snap.writable !== false : false

      const [draft, setDraft] = useState(null)
      const [dirty, setDirty] = useState(false)
      const [saving, setSaving] = useState(false)
      const [pipelineNote, setPipelineNote] = useState(null)
      const [cred, setCred] = useState({ loading: Boolean(creds), info: {}, error: null })

      useEffect(() => {
        if (!ready || dirty) return
        setDraft({
          search: normalizeDraft(value.searchStages, 'search'),
          fetch: normalizeDraft(value.fetchStages, 'fetch'),
        })
      }, [ready, revision, dirty])

      const refresh = useCallback(async () => {
        if (!creds) {
          setCred({ loading: false, info: {}, error: 'Credential store is not available in this page.' })
          return
        }
        try {
          const info = await describeAll()
          setCred({ loading: false, info, error: null })
        } catch (err) {
          setCred((prev) => ({ ...prev, loading: false, error: String(err && err.message ? err.message : err) }))
        }
      }, [])

      useEffect(() => {
        refresh()
      }, [refresh])

      if (view === 'summary') return 'Ordered search & fetch pipelines, multi-key API credentials'

      if (!draft) {
        return el('div', { style: { fontSize: 12, opacity: 0.75 } },
          snap && snap.status === 'unavailable' ? 'Configuration form is not available for this row.' : 'Loading settings...')
      }

      const setStages = (section, next) => {
        setDraft((prev) => ({ ...(prev || {}), [section]: next }))
        setDirty(true)
        setPipelineNote(null)
      }

      const save = async () => {
        if (!form || !ready || !writable) return
        const searchStages = cleanStages(draft.search, 'search')
        const fetchStages = cleanStages(draft.fetch, 'fetch')
        const ops = []
        if (JSON.stringify(searchStages) !== JSON.stringify(value.searchStages || [])) {
          ops.push({ op: 'set', path: ['searchStages'], value: searchStages })
        }
        if (JSON.stringify(fetchStages) !== JSON.stringify(value.fetchStages || [])) {
          ops.push({ op: 'set', path: ['fetchStages'], value: fetchStages })
        }
        if (ops.length === 0) {
          setPipelineNote({ kind: 'muted', text: 'Nothing changed.' })
          return
        }
        setSaving(true)
        try {
          const accepted = await form.mutate(ops, revision)
          if (accepted) {
            setDirty(false)
            setPipelineNote({ kind: 'ok', text: 'Saved. The new pipeline is used on the next search or fetch.' })
          } else {
            setPipelineNote({ kind: 'err', text: 'The Host refused the change (stale form or invalid value). Reload and try again.' })
          }
        } catch (err) {
          setPipelineNote({ kind: 'err', text: 'Save failed: ' + String(err && err.message ? err.message : err) })
        } finally {
          setSaving(false)
        }
      }

      const disabled = !ready || !writable || saving

      return el('div', { style: { display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 900 } },
        el('div', { style: { fontSize: 12, lineHeight: 1.6, opacity: 0.8 } },
          'This card controls two pipelines: Web search (the smart-search provider) and Web reading (smart-extract plus the web_extract tool). Provider order and parallel stages are saved in plugin configuration; API keys are stored separately in the DSH credential store and are never shown again.'),
        !form
          ? el('div', { style: hintStyle }, 'Configuration form is not available for this row.')
          : null,
        snap && snap.status === 'loading'
          ? el('div', { style: hintStyle }, 'Loading settings...')
          : null,
        !writable && form
          ? el('div', { style: hintStyle }, 'This profile stores configuration read-only; pipeline edits are disabled.')
          : null,
        PipelineSection({ section: 'search', title: 'Web search', stages: draft.search, onChange: (next) => setStages('search', next), disabled }),
        PipelineSection({ section: 'fetch', title: 'Web reading', stages: draft.fetch, onChange: (next) => setStages('fetch', next), disabled }),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: -8, marginBottom: 12 } },
          el('button', { type: 'button', style: buttonStyle, disabled: disabled || !dirty, onClick: save }, saving ? 'Saving...' : 'Save pipelines'),
          pipelineNote
            ? el('span', { style: { fontSize: 12, color: pipelineNote.kind === 'err' ? 'var(--dsw-alias-state-error-primary, #c44)' : 'inherit', opacity: pipelineNote.kind === 'muted' ? 0.7 : 1 } }, pipelineNote.text)
            : null),
        el('div', { style: { borderTop: '1px solid var(--dsw-alias-border-l, #888)', paddingTop: 12 } },
          el('h4', { style: { margin: '0 0 4px', fontSize: 14, fontWeight: 600 } }, 'API keys'),
          el('div', { style: { ...hintStyle, marginBottom: 8 } },
            'Add one or more keys per provider (one per account/email). Keys rotate automatically when one hits a quota or auth error. Expand a provider to add or remove keys. Legacy inline keys from the old settings (Tavily / Exa / Firecrawl) still work as a fallback when no key is added here.'),
          cred.loading ? el('div', { style: hintStyle }, 'Reading credential store...') : null,
          cred.error ? el('div', { style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary, #c44)', marginBottom: 8 } }, cred.error) : null,
          providersFor('search').map((provider) => el(KeyDetails, { key: 'search-' + provider.id, provider, info: cred.info, refresh })),
          providersFor('fetch').map((provider) => el(KeyDetails, { key: 'fetch-' + provider.id, provider, info: cred.info, refresh }))))
    }

    function apply(ctx) {
      creds = ctx.remote && ctx.remote.credentials ? ctx.remote.credentials : null
      ctx.slots.inject('plugins.row.config', () =>
        ctx.slots.register({ name: 'plugins.row.config', key: 'research-tetralogy#research-tetralogy' }, ResearchCard))
      ctx.slots.inject('plugins.item', () =>
        ctx.slots.register({ name: 'plugins.item', id: 'research-tetralogy', label: 'Research tetralogy', order: 100 }, ResearchCard))
    }

    exports.name = 'research-tetralogy'
    exports.inject = ['slots', 'remote', 'remote.credentials']
    exports.apply = apply
    return module.exports
  },
})
