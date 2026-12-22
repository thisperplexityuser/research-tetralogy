/**
 * Headless Chrome over CDP without dependencies (Node >= 22 has a global
 * WebSocket). Opens one page target in the running Chrome, navigates, waits
 * for `document.readyState === 'complete'`, reads title/text/final URL, then
 * closes the target.
 */

import { sleep, throwIfAborted, withTimeout } from './http.js'

function connect(wsUrl, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false
    const ws = new WebSocket(wsUrl)
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      try {
        ws.close()
      } catch {
        /* ignore */
      }
      reject(new Error('CDP websocket connect timeout'))
    }, timeoutMs)
    ws.addEventListener('open', () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(ws)
    }, { once: true })
    ws.addEventListener('error', () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(new Error('CDP websocket connect failed'))
    }, { once: true })
  })
}

function makeSession(ws) {
  let nextId = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    let msg
    try {
      msg = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8'))
    } catch {
      return
    }
    if (msg?.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(`CDP error: ${msg.error.message ?? JSON.stringify(msg.error)}`))
      else resolve(msg.result)
    }
  })
  ws.addEventListener('close', () => {
    for (const { reject } of pending.values()) reject(new Error('CDP websocket closed'))
    pending.clear()
  })
  const send = (method, params = {}, timeoutMs = 15_000) => new Promise((resolve, reject) => {
    const id = ++nextId
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`CDP ${method} timeout`))
    }, timeoutMs)
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v) },
      reject: (e) => { clearTimeout(timer); reject(e) },
    })
    try {
      ws.send(JSON.stringify({ id, method, params }))
    } catch (err) {
      clearTimeout(timer)
      pending.delete(id)
      reject(err)
    }
  })
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r?.exceptionDetails) throw new Error('CDP evaluate threw')
    return r?.result?.value
  }
  return { send, evaluate }
}

const PAGE_INFO_JS = `JSON.stringify({
  title: document.title || '',
  text: document.body ? (document.body.innerText || '') : '',
  url: location.href || '',
  status: ((performance.getEntriesByType('navigation')[0] || {}).responseStatus || 0)
})`

/**
 * Load one URL in headless Chrome via CDP and return its readable text.
 * @param {string} url
 * @param {{ cdpUrl?: string, timeoutMs?: number, signal?: AbortSignal }} options
 * @returns {Promise<{ url: string, title: string, text: string, status: number|null }>}
 */
export async function chromeFetch(url, options = {}) {
  const base = String(options.cdpUrl || 'http://127.0.0.1:9222').replace(/\/+$/, '')
  const timeoutMs = Math.max(1_000, Number(options.timeoutMs) || 30_000)
  const signal = options.signal
  const deadline = Date.now() + timeoutMs
  let targetId = null
  let ws = null
  try {
    throwIfAborted(signal)
    // Open a fresh tab. Modern Chrome requires PUT; fall back to GET for older builds.
    let createRes = await fetch(`${base}/json/new?about:blank`, { method: 'PUT', signal: withTimeout(signal, 5_000) })
    if (!createRes.ok) {
      createRes = await fetch(`${base}/json/new?about:blank`, { signal: withTimeout(signal, 5_000) })
    }
    if (!createRes.ok) throw new Error(`CDP /json/new answered HTTP ${createRes.status}`)
    const target = await createRes.json()
    targetId = target?.id ?? null
    if (!target?.webSocketDebuggerUrl) throw new Error('CDP target has no webSocketDebuggerUrl')
    ws = await connect(target.webSocketDebuggerUrl, 5_000)
    const { send, evaluate } = makeSession(ws)
    await send('Page.enable')
    await send('Page.navigate', { url })
    let info = null
    while (Date.now() < deadline) {
      throwIfAborted(signal)
      await sleep(500, signal)
      try {
        const ready = await evaluate('document.readyState')
        if (ready === 'complete') {
          const raw = await evaluate(PAGE_INFO_JS)
          const parsed = raw ? JSON.parse(raw) : null
          if (parsed && String(parsed.text || '').trim().length > 0) {
            info = parsed
            break
          }
          if (parsed && Date.now() + 1500 > deadline) {
            info = parsed
            break
          }
        }
      } catch {
        /* page still navigating or context swapped; retry until the deadline */
      }
    }
    if (!info) throw new Error('CDP page did not finish loading in time')
    return {
      url: String(info.url || url),
      title: String(info.title || ''),
      text: String(info.text || '').trim(),
      status: Number(info.status) || null,
    }
  } finally {
    try {
      ws?.close()
    } catch {
      /* ignore */
    }
    if (targetId) {
      try {
        await fetch(`${base}/json/close/${encodeURIComponent(targetId)}`, { signal: withTimeout(undefined, 3_000) })
      } catch {
        /* ignore */
      }
    }
  }
}
