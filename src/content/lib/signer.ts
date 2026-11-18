const ONDEMAND = /(\d+):\s*["']ondemand\.s["'][\s\S]*?\}\)\[e\]\s*\|\|\s*e\)\s*\+\s*["']\.["']\s*\+\s*\(\{[\s\S]*?\b\1:\s*["']([a-zA-Z0-9_-]+)["']/s
const KEY_INDICES = /\(\w\[(\d{1,2})\],\s*16\)/g
const SALT = 'obfiowerehiring'
const CACHE_KEY = '__MS_TX_KEY__'
const TOKEN_TTL = 3600 * 1000
const RETRY_DELAY = 30000

interface SignerState {
  keyBytes: number[]
  animationKey: string
}

class TransactionSigner {
  keyBytes: number[]
  animationKey: string

  constructor(keyBytes: number[], animationKey: string) {
    this.keyBytes = keyBytes
    this.animationKey = animationKey
  }

  static async create(document: Document): Promise<TransactionSigner> {
    const keyBytes = Array.from(atob(getVerification(document)), (char) => char.charCodeAt(0))
    const [first, rest] = await fetchKeyIndices(document)
    const frames = parseAnimationFrames(document, keyBytes)[keyBytes[first] % 16]
    if (!frames?.length) throw new Error('x-client-transaction-id: no animation frame data')
    const rotation = Math.round(rest.reduce((total, index) => total * (keyBytes[index] % 16), 1) / 10) * 10
    return new TransactionSigner(keyBytes, buildAnimationKey(frames, rotation / 4096))
  }

  async generateAsync(method: string, path: string): Promise<string> {
    const seconds = Math.floor((Date.now() - 1682924400000) / 1000)
    const time = [seconds & 255, (seconds >> 8) & 255, (seconds >> 16) & 255, (seconds >> 24) & 255]
    const input = `${method}!${path}!${seconds}${SALT}${this.animationKey}`
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input)))
    const mask = Math.floor(Math.random() * 256)
    const bytes = [...this.keyBytes, ...time, ...digest.slice(0, 16), 3]
    return btoa(String.fromCharCode(mask, ...bytes.map((byte) => byte ^ mask))).replace(/=/g, '')
  }
}

function getVerification(document: Document): string {
  const value = document.querySelector("[name='twitter-site-verification']")?.getAttribute('content')
  if (!value) throw new Error('x-client-transaction-id: twitter-site-verification meta not found')
  return value
}

async function fetchKeyIndices(document: Document): Promise<[number, number[]]> {
  const url = findOndemandUrl(document)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`x-client-transaction-id: ${url} returned ${response.status}`)
  const indices = Array.from((await response.text()).matchAll(KEY_INDICES), (match) => parseInt(match[1], 10))
  if (!indices.length) throw new Error('x-client-transaction-id: no key byte indices in the ondemand chunk')
  return [indices[0], indices.slice(1)]
}

function findOndemandUrl(document: Document): string {
  const candidates = Array.from(document.querySelectorAll('script'), (script) => script.textContent || '')
    .filter((text) => text.includes('ondemand.s'))
    .concat(document.documentElement.outerHTML)
  for (const candidate of candidates) {
    const match = ONDEMAND.exec(candidate)
    if (match) return `https://abs.twimg.com/responsive-web/client-web/ondemand.s.${match[2]}a.js`
  }
  throw new Error('x-client-transaction-id: ondemand.s chunk not found')
}

function parseAnimationFrames(document: Document, keyBytes: number[]): number[][] {
  const path = document.querySelectorAll("[id^='loading-x-anim']")[keyBytes[5] % 4]?.children[0]?.children[1]?.getAttribute('d')
  if (!path) return []
  return path.substring(9).split('C').map((segment) => {
    const numbers = segment.replace(/[^\d]+/g, ' ').trim()
    return numbers === '' ? [] : numbers.split(/\s+/).map((value) => parseInt(value, 10))
  })
}

function interpolate(value: number, from: number, to: number, floor: boolean): number {
  const result = value * (to - from) / 255 + from
  return floor ? Math.floor(result) : Math.round(result * 100) / 100
}

function buildAnimationKey(frame: number[], progress: number): string {
  const first = frame.slice(0, 3).concat([1])
  const last = frame.slice(3, 6).concat([1])
  const degrees = interpolate(frame[6] ?? 0, 60, 360, true)
  const controls = frame.slice(7).map((value, index) => interpolate(value, index % 2 ? -1 : 0, 1, false))
  const curved = bezier(controls, progress)
  const start = interpolateVector(first, last, curved).map((value) => (value > 0 ? value : 0))
  const rotation = interpolateVector([0], [degrees], curved)[0]
  const parts = start.slice(0, -1).map((value) => Math.round(value).toString(16))
  for (const value of rotationMatrix(rotation)) {
    const hex = toHex(Math.abs(Math.round(value * 100) / 100))
    parts.push(hex.startsWith('.') ? `0${hex}`.toLowerCase() : hex || '0')
  }
  return parts.concat('0', '0').join('').replace(/[.-]/g, '')
}

function bezier(values: number[], progress: number): number {
  if (progress <= 0) {
    let result = 0
    if (values[0] > 0) result = values[1] / values[0]
    else if (values[1] === 0 && values[2] > 0) result = values[3] / values[2]
    return result * progress
  }
  if (progress >= 1) {
    let result = 0
    if (values[2] < 1) result = (values[3] - 1) / (values[2] - 1)
    else if (values[2] === 1 && values[0] < 1) result = (values[1] - 1) / (values[0] - 1)
    return 1 + result * (progress - 1)
  }
  let low = 0
  let high = 1
  let middle = 0
  while (low < high) {
    middle = (low + high) / 2
    const value = cubic(values[0], values[2], middle)
    if (Math.abs(progress - value) < 1e-5) return cubic(values[1], values[3], middle)
    if (value < progress) low = middle
    else high = middle
  }
  return cubic(values[1], values[3], middle)
}

function cubic(from: number, to: number, progress: number): number {
  return 3 * from * (1 - progress) * (1 - progress) * progress + 3 * to * (1 - progress) * progress * progress + progress * progress * progress
}

function interpolateVector(from: number[], to: number[], progress: number): number[] {
  return from.map((value, index) => value * (1 - progress) + to[index] * progress)
}

function rotationMatrix(degrees: number): number[] {
  const radians = degrees * Math.PI / 180
  return [Math.cos(radians), -Math.sin(radians), Math.sin(radians), Math.cos(radians)]
}

function toHex(value: number): string {
  let integer = Math.floor(value)
  let fraction = value - integer
  const parts: string[] = []
  while (integer > 0) {
    integer = Math.floor(value / 16)
    const digit = Math.floor(value - integer * 16)
    parts.unshift(digit > 9 ? String.fromCharCode(digit + 55) : String(digit))
    value = integer
  }
  if (fraction === 0) return parts.join('')
  parts.push('.')
  while (fraction > 0) {
    fraction *= 16
    const digit = Math.floor(fraction)
    fraction -= digit
    parts.push(digit > 9 ? String.fromCharCode(digit + 55) : String(digit))
  }
  return parts.join('')
}

function readCache(): TransactionSigner | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const state = JSON.parse(raw) as (SignerState & {ts: number}) | null
    if (!state || typeof state.ts !== 'number' || Date.now() - state.ts > TOKEN_TTL || !Array.isArray(state.keyBytes) || !state.keyBytes.length || typeof state.animationKey !== 'string' || !state.animationKey) return null
    return new TransactionSigner(state.keyBytes, state.animationKey)
  } catch {
    return null
  }
}

function writeCache(signer: TransactionSigner): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({keyBytes: signer.keyBytes, animationKey: signer.animationKey, ts: Date.now()}))
  } catch { /* ignore */ }
}

let pending: Promise<TransactionSigner> | undefined

function getSigner(): Promise<TransactionSigner> {
  if (!pending) {
    const cached = readCache()
    if (cached) {
      pending = Promise.resolve(cached)
      return pending
    }
    pending = (
      typeof document !== 'undefined' && document.querySelector('meta[name="twitter-site-verification"]') && document.querySelector('svg[id^="loading-x-anim"]')
        ? TransactionSigner.create(document)
        : Promise.reject(new Error('no document signer available'))
    )
      .catch(() => fetch('/i/jf/', {credentials: 'include'})
        .then((response) => {
          if (!response.ok) throw new Error(`/i/jf/ returned ${response.status}`)
          return response.text()
        })
        .then((html) => TransactionSigner.create(new DOMParser().parseFromString(html, 'text/html'))))
      .then((signer) => {
        writeCache(signer)
        return signer
      })
      .catch((error) => {
        console.warn('x-client-transaction-id bootstrap failed:', error)
        setTimeout(() => { pending = undefined }, RETRY_DELAY)
        throw error
      })
  }
  return pending
}

export async function transactionId(method: string, url: string): Promise<string | undefined> {
  try {
    const {origin, pathname} = new URL(url, location.origin)
    if (origin !== location.origin || !pathname.startsWith('/i/api/')) return undefined
    const signer = await getSigner()
    return await signer.generateAsync(method.toUpperCase(), pathname)
  } catch {
    return undefined
  }
}

export async function withTransactionId(headers: Record<string, string>, method: string, url: string): Promise<Record<string, string>> {
  const id = await transactionId(method, url)
  return id ? {...headers, 'x-client-transaction-id': id} : headers
}
