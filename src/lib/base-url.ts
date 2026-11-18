// Shared between the content script and the background service worker.
export const DEFAULT_BASE_URL = 'https://magicsync.dev'
export const BASE_URL_STORAGE_KEY = 'msBaseUrl'

/** Normalizes a user-provided base URL (strips trailing slash, validates http(s)). */
export function normalizeBaseUrl(value?: string | null): string {
  const raw = (value || '').trim()
  if (!raw) return DEFAULT_BASE_URL
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return DEFAULT_BASE_URL
    const path = url.pathname === '/' ? '' : url.pathname.replace(/\/+$/, '')
    return `${url.origin}${path}`
  } catch {
    return DEFAULT_BASE_URL
  }
}
