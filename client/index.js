/**
 * research-tetralogy browser bundle (single file, loaded via __ModuleLoader__).
 *
 * Contributes the plugin's own row page card on the Plugins page: three
 * write-only API key fields (Tavily, Exa, Firecrawl) and the Chrome CDP URL.
 * The Host redacts secret values from the form snapshot, so a key is never
 * echoed back; leaving a key field blank keeps the stored value.
 *
 * Hand-written CJS factory, no build step. `react` comes from the shell.
 */

window.__ModuleLoader__.load({
  id: 'research-tetralogy',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const el = React.createElement
    const { useState } = React

    const KEY_FIELDS = [
      { key: 'tavilyApiKey', label: 'Tavily API key', hint: 'Required for web_search and smart-extract layer 2.' },
      { key: 'exaApiKey', label: 'Exa API key', hint: 'Optional. Feeds the Chrome||Exa layer and the provisional fallback.' },
      { key: 'firecrawlApiKey', label: 'Firecrawl API key', hint: 'Optional. Feeds the live-render Firecrawl layer.' },
    ]

    const inputStyle = {
      width: '100%',
      boxSizing: 'border-box',
      padding: '6px 8px',
      borderRadius: 6,
      border: '1px solid var(--dsw-alias-border-l, #888)',
      background: 'transparent',
      color: 'inherit',
      font: 'inherit',
      fontSize: 12,
    }
    const labelStyle = { display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }
    const hintStyle = { fontSize: 11, opacity: 0.65, marginBottom: 4 }
    const rowStyle = { marginBottom: 12 }
    const buttonStyle = {
      padding: '6px 12px',
      borderRadius: 6,
      border: '1px solid var(--dsw-alias-border-l, #888)',
      background: 'transparent',
      color: 'inherit',
      cursor: 'pointer',
      font: 'inherit',
      fontSize: 12,
    }

    function KeyCard(props) {
      const { view, form } = props
      const [draft, setDraft] = useState({})
      const [note, setNote] = useState(null)
      const [saving, setSaving] = useState(false)

      if (view === 'summary') return 'Tavily / Exa / Firecrawl API keys and CDP settings'

      const snap = form ? form.state : null
      const value = (snap && snap.value) || {}
      const status = snap ? snap.status : 'unavailable'
      const revision = snap ? snap.revision : undefined
      const writable = snap ? snap.writable !== false : false

      const setField = (key) => (event) => {
        const next = { ...draft }
        next[key] = event.target.value
        setDraft(next)
        setNote(null)
      }

      const save = async () => {
        if (!form) return
        const ops = []
        for (const field of KEY_FIELDS) {
          const v = String(draft[field.key] ?? '').trim()
          if (v.length > 0) ops.push({ op: 'set', path: [field.key], value: v })
        }
        if (typeof draft.cdpUrl === 'string' && draft.cdpUrl.trim().length > 0 && draft.cdpUrl.trim() !== (value.cdpUrl ?? '')) {
          ops.push({ op: 'set', path: ['cdpUrl'], value: draft.cdpUrl.trim() })
        }
        if (ops.length === 0) {
          setNote({ kind: 'muted', text: 'Nothing to save: type a key (or change the CDP URL) first.' })
          return
        }
        setSaving(true)
        try {
          const accepted = await form.mutate(ops, revision)
          if (accepted) {
            setDraft({})
            setNote({ kind: 'ok', text: 'Saved. The plugin reads the new value on the next search or fetch.' })
          } else {
            setNote({ kind: 'err', text: 'The Host refused the change (invalid field or stale form). Reload the page and try again.' })
          }
        } catch (error) {
          setNote({ kind: 'err', text: 'Save failed: ' + String(error && error.message ? error.message : error) })
        } finally {
          setSaving(false)
        }
      }

      return el('div', { style: { display: 'flex', flexDirection: 'column', maxWidth: 520 } },
        el('div', { style: { fontSize: 12, lineHeight: 1.5, marginBottom: 12, opacity: 0.8 } },
          'Keys are write-only: the stored value is never shown again. Enter a new value to replace it, or leave the field blank to keep what is stored.'),
        status === 'loading'
          ? el('div', { style: { fontSize: 12, opacity: 0.7 } }, 'Loading settings...')
          : null,
        !form
          ? el('div', { style: { fontSize: 12, opacity: 0.7 } }, 'Configuration form is not available for this row.')
          : null,
        KEY_FIELDS.map((field) => el('div', { key: field.key, style: rowStyle },
          el('label', { style: labelStyle, htmlFor: 'rsx-' + field.key }, field.label),
          el('div', { style: hintStyle }, field.hint),
          el('input', {
            id: 'rsx-' + field.key,
            type: 'password',
            autoComplete: 'off',
            spellCheck: false,
            style: inputStyle,
            placeholder: 'write-only; leave blank to keep the stored key',
            value: draft[field.key] ?? '',
            onChange: setField(field.key),
            disabled: !form || saving,
          }))),
        el('div', { style: rowStyle },
          el('label', { style: labelStyle, htmlFor: 'rsx-cdpUrl' }, 'Chrome CDP URL'),
          el('div', { style: hintStyle }, 'Layer 3/4. Default: http://127.0.0.1:9222'),
          el('input', {
            id: 'rsx-cdpUrl',
            type: 'text',
            autoComplete: 'off',
            spellCheck: false,
            style: inputStyle,
            placeholder: value.cdpUrl ?? 'http://127.0.0.1:9222',
            value: draft.cdpUrl ?? '',
            onChange: setField('cdpUrl'),
            disabled: !form || saving,
          })),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
          el('button', { type: 'button', style: buttonStyle, disabled: !form || saving, onClick: save }, saving ? 'Saving...' : 'Save keys'),
          note
            ? el('span', { style: { fontSize: 12, color: note.kind === 'err' ? 'var(--dsw-alias-state-error-primary, #c44)' : 'inherit', opacity: note.kind === 'muted' ? 0.7 : 1 } }, note.text)
            : null,
          !writable && form ? el('span', { style: { fontSize: 11, opacity: 0.6 } }, '(profile patch is readonly)') : null))
    }

    function apply(ctx) {
      // The row page under the bundle's Components section (the original path).
      ctx.slots.inject('plugins.row.config', () =>
        ctx.slots.register({ name: 'plugins.row.config', key: 'research-tetralogy#research-tetralogy' }, KeyCard))
      // A top-level "Research Tetralogy" card in Plugins -> Installed, so the
      // API-key form is one click away instead of hidden at the bottom of the
      // bundle page. The item id must equal the config namespace (the row id).
      ctx.slots.inject('plugins.item', () =>
        ctx.slots.register({ name: 'plugins.item', id: 'research-tetralogy', label: 'Research Tetralogy', order: 100 }, KeyCard))
    }

    exports.name = 'research-tetralogy'
    exports.inject = ['slots']
    exports.apply = apply
    return module.exports
  },
})
