/**
 * Abort/timeout helpers shared by the layers. Every provider call receives a
 * caller signal (the tool-call budget) and layers add their own per-stage
 * timeout on top of it.
 */

/** Return a signal that aborts when the caller signal or the timeout fires. */
export function withTimeout(signal, timeoutMs) {
  const timer = AbortSignal.timeout(Math.max(1, Number(timeoutMs) || 1))
  if (signal === undefined || signal === null) return timer
  return AbortSignal.any([signal, timer])
}

/** Promise-based sleep that rejects when `signal` aborts. */
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('aborted'))
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason ?? new Error('aborted'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Throw the abort reason if the caller already cancelled the operation. */
export function throwIfAborted(signal) {
  if (signal?.aborted) throw signal.reason ?? new Error('aborted')
}

/**
 * Read a response body as text with a character cap (keeps a bounded amount
 * of memory even when a site streams an enormous page).
 */
export async function readText(res, maxChars = 3_000_000) {
  const reader = res.body?.getReader?.()
  if (!reader) {
    const t = await res.text()
    return t.length > maxChars ? t.slice(0, maxChars) : t
  }
  const decoder = new TextDecoder('utf-8')
  let out = ''
  let done = false
  while (!done) {
    const { value, done: d } = await reader.read()
    done = d
    if (value) {
      out += decoder.decode(value, { stream: true })
      if (out.length >= maxChars) {
        out = out.slice(0, maxChars)
        try {
          await reader.cancel()
        } catch {
          /* ignore */
        }
        break
      }
    }
  }
  try {
    out += decoder.decode()
  } catch {
    /* ignore */
  }
  return out
}
