import type {Tweet} from './types'
import {detectPlatform, isProtectedPlatformPath, profileHandleFromPath} from './platform'

/** Canonical URL for a post on its source platform. */
export function postUrl(tweet: Tweet, handle?: string): string {
  const platform = tweet.platform || detectPlatform().id
  if (platform === 'instagram') {
    const code = (tweet as any).shortcode
    if (code) return `https://www.instagram.com/p/${code}/`
    return handle ? `https://www.instagram.com/${handle}/` : 'https://www.instagram.com/'
  }
  if (platform === 'linkedin') {
    const urn = String(tweet.id).startsWith('urn:') ? tweet.id : `urn:li:activity:${tweet.id}`
    return `https://www.linkedin.com/feed/update/${urn}/`
  }
  if (platform === 'facebook') {
    return `https://www.facebook.com/reel/${tweet.id}/`
  }
  return handle ? `https://x.com/${handle}/status/${tweet.id}` : `https://x.com/i/status/${tweet.id}`
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const DATE_TOKENS = /\[([^\]]+)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|HH|H|hh|h|mm|m|ss|s|A|a/g

function pad(value: string | number, length: number): string {
  const text = String(value)
  return text.length >= length ? text : `${'0'.repeat(length - text.length)}${text}`
}

/** Formats a timestamp with dayjs-style tokens (matches the original implementation). */
export function formatDate(value: number | Date | string, pattern: string): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return 'Invalid Date'

  const year = date.getFullYear()
  const month = date.getMonth()
  const day = date.getDate()
  const hours = date.getHours()
  const minutes = date.getMinutes()
  const seconds = date.getSeconds()
  const hour12 = hours % 12 || 12

  return pattern.replace(DATE_TOKENS, (token, literal?: string) => {
    if (literal !== undefined) return literal
    switch (token) {
      case 'YYYY': return pad(year, 4)
      case 'YY': return String(year).slice(-2)
      case 'MMMM': return MONTHS[month]
      case 'MMM': return MONTHS[month].slice(0, 3)
      case 'MM': return pad(month + 1, 2)
      case 'M': return String(month + 1)
      case 'DD': return pad(day, 2)
      case 'D': return String(day)
      case 'HH': return pad(hours, 2)
      case 'H': return String(hours)
      case 'hh': return pad(hour12, 2)
      case 'h': return String(hour12)
      case 'mm': return pad(minutes, 2)
      case 'm': return String(minutes)
      case 'ss': return pad(seconds, 2)
      case 's': return String(seconds)
      case 'A': return hours < 12 ? 'AM' : 'PM'
      case 'a': return hours < 12 ? 'am' : 'pm'
      default: return token
    }
  })
}

function shortMonthDate(date: Date, pattern: string): string | null {
  const month = MONTHS[date.getMonth()].slice(0, 3)
  const day = date.getDate()
  const year = date.getFullYear()
  if (pattern === 'MMM D') return `${month} ${day}`
  if (pattern === 'MMM DD') return `${month} ${String(day).padStart(2, '0')}`
  if (pattern === "MMM D, 'YY") return `${month} ${day}, '${String(year % 100).padStart(2, '0')}`
  if (pattern === 'MMM D, YYYY h:mm A') {
    const hours = date.getHours()
    const hour12 = hours % 12 || 12
    const minutes = String(date.getMinutes()).padStart(2, '0')
    return `${month} ${day}, ${year} ${hour12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`
  }
  return null
}

/** "3h ago", "2d ago", with the original date-based fallbacks. */
export function relativeTime(value: number | Date | string, pattern?: string): string {
  const time = typeof value === 'number'
    ? value
    : value instanceof Date
      ? value.getTime()
      : new Date(value).getTime()
  if (Number.isNaN(time)) return pattern ? formatDate(value, pattern) : 'NaN-NaN-NaN'

  const now = Date.now()
  const delta = now - time
  const seconds = Math.floor(delta / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (delta < 0) {
    if (days < -30) return formatDate(time, 'MMM, DD YYYY hh:mm A')
    if (days < -1) return formatDate(time, 'MMM, DD hh:mm A')
    if (hours < -1) return `in ${-1 * hours}h`
    return `in ${-1 * minutes}m`
  }
  if (seconds < 60) return `${seconds}s ago`
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`

  const date = new Date(time)
  if (!pattern) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }
  const adjusted = (pattern === 'MMM DD' || pattern === 'MMM D') && (days > 365 || new Date(now).getFullYear() - date.getFullYear() > 0)
    ? "MMM D, 'YY"
    : pattern
  return shortMonthDate(date, adjusted) ?? formatDate(date, adjusted)
}

function trimDecimal(value: number, options?: {useDecimal?: boolean}): string {
  const text = String(value)
  if (options?.useDecimal) return text.match(/^-?\d+(?:\.\d{0,1})?/)?.[0]?.replace('.0', '') ?? text
  return text.includes('.') ? text.slice(0, text.indexOf('.')) : text
}

/** 1234 -> 1.2k, 1500000 -> 1.5M, etc. */
export function formatCount(value: number, options?: {useDecimal?: boolean; minValue?: number}): string | number {
  if (!value) return 0
  if (value < 0) return `-${formatCount(-1 * value, options)}`
  if (options?.minValue && value < options.minValue) {
    return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  }
  if (value >= 1e9) return `${trimDecimal(value / 1e9, options)}B`
  if (value >= 1e6) return `${trimDecimal(value / 1e6, options)}M`
  if (value >= 1e3) return `${trimDecimal(value / 1e3, options)}k`
  return value
}

export function escapeHtml(value: string): string {
  let result = ''
  let cursor = 0
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    let replacement = ''
    if (code === 38) replacement = '&amp;'
    else if (code === 60) replacement = '&lt;'
    else if (code === 62) replacement = '&gt;'
    else if (code === 34) replacement = '&quot;'
    else if (code === 39) replacement = '&#39;'
    else continue
    result += value.slice(cursor, index) + replacement
    cursor = index + 1
  }
  return cursor === 0 ? value : result + value.slice(cursor)
}

export function unescapeHtml(value: string): string {
  if (!value || !value.includes('&')) return value
  let result = value
  if (result.includes('&amp;')) result = result.replaceAll('&amp;', '&')
  if (result.includes('&lt;')) result = result.replaceAll('&lt;', '<')
  if (result.includes('&gt;')) result = result.replaceAll('&gt;', '>')
  if (result.includes('&quot;')) result = result.replaceAll('&quot;', '"')
  if (result.includes('&#39;')) result = result.replaceAll('&#39;', "'")
  if (result.includes('&apos;')) result = result.replaceAll('&apos;', "'")
  if (result.includes('&#')) {
    result = result.replace(/&#(\d+);/g, (_match, code: string) => String.fromCharCode(parseInt(code, 10)))
    result = result.replace(/&#x([0-9a-fA-F]+);/g, (_match, code: string) => String.fromCharCode(parseInt(code, 16)))
  }
  return result
}

function isWebUrl(value: string): boolean {
  if (!value || typeof value !== 'string') return false
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

function stripTrackingUrls(value: string): string {
  if (!value) return ''
  if (!value.includes('/') || (!value.includes('t.co/') && !value.includes('pic.') && !/t\.co\/|pic\./i.test(value))) {
    return value.trim()
  }
  return value.replace(/(https?:\/\/)?(pic\.x\.com|pic\.twitter\.com|t\.co)\/\w+/gi, '').trim()
}

export interface ParsedTweetText {
  users: string[]
  textContent: string
  retweet_to_screen_name?: string
  contentHTML: string
}

/** Converts tweet text + entities into linkified HTML and plain text. */
export function parseTweetText(text: string, tweet?: Tweet | null): ParsedTweetText {
  const entities = tweet?.entities
  const replyTo = tweet?.in_reply_to_screen_name
  let users: string[] = []
  let plain = unescapeHtml(text || '').replaceAll('\0', '')

  if (plain.startsWith('@')) {
    if (replyTo && plain.startsWith(`@${replyTo}`)) plain = plain.substring(replyTo.length + 2)
    if (plain.match(/\s([a-z]|\u00a9|\u00ae|[\u2000-\u3300]|\ud83c[\ud000-\udfff]|\ud83d[\ud000-\udfff]|\ud83e[\ud000-\udfff])/)) {
      while (plain.startsWith('@')) {
        const end = plain.includes(' ') ? plain.indexOf(' ') : plain.length
        users.push(plain.substring(1, end))
        plain = plain.substring(end + 1)
      }
    }
  }

  let raw = plain
  let html = escapeHtml(plain)
  const links: string[] = []

  entities?.urls?.forEach(({url, display_url, expanded_url}) => {
    if (!url) return
    const escaped = escapeHtml(url)
    if (display_url?.match(/^pic\.(x|twitter)\.com\//)) {
      html = html.replaceAll(escaped, '')
      raw = raw.replaceAll(url, '')
      return
    }
    const label = display_url || expanded_url || url
    const target = expanded_url && isWebUrl(expanded_url) ? expanded_url.trim() : url && isWebUrl(url) ? url.trim() : null
    if (target) {
      const index = links.length
      links.push(`<a class="text-[#1d9bf0] hover:underline" href="${escapeHtml(target)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`)
      html = html.replaceAll(escaped, `\0URL${index}\0`)
    } else {
      html = html.replaceAll(escaped, escapeHtml(label))
    }
    raw = raw.replaceAll(url, label)
  })

  entities?.media?.forEach(({url}) => {
    if (url) {
      html = html.replaceAll(escapeHtml(url), '')
      raw = raw.replaceAll(url, '')
    }
  })

  html = stripTrackingUrls(html)
  raw = stripTrackingUrls(raw)

  let retweetTo: string | undefined
  if (html.startsWith('RT @')) {
    retweetTo = html.substring(html.indexOf('@') + 1, html.indexOf(':'))
    html = html.substring(html.indexOf(':') + 2)
    raw = raw.substring(raw.indexOf(':') + 2)
  }

  let result = html.trim()
  if (result.includes('@')) {
    result = result.replace(/@([a-z0-9_]+)/gi, '<a class="text-[#1d9bf0] hover:underline" href="/$1">@$1</a>')
  }
  if (result.includes('#')) {
    result = result.replace(/#([a-z][a-z0-9_]+)/gi, '<a class="text-[#1d9bf0] hover:underline" href="/hashtag/$1?src=hashtag_click">#$1</a>')
  }
  if (links.length > 0) {
    result = result.replace(/\u0000URL(\d+)\u0000/g, (_match, index: string) => links[Number(index)] || '')
  }

  return {users, textContent: raw.trim(), retweet_to_screen_name: retweetTo, contentHTML: result}
}

export function getPlainText(tweet: Tweet): string {
  const text = parseTweetText(tweet.full_text, tweet).textContent.trim()
  return unescapeHtml(text || tweet.full_text || '').trim()
}

export function isRetweet(tweet: Tweet): boolean {
  return !!(tweet.full_text?.startsWith('RT @') || tweet.retweeted_status_id_str)
}

export function isReply(tweet: Tweet): boolean {
  return !!(tweet.in_reply_to_status_id_str || tweet.full_text?.startsWith('@') || (tweet.conversation_id_str && tweet.id !== tweet.conversation_id_str))
}

export function isQuote(tweet: Tweet): boolean {
  return !!(tweet.is_quote_status || tweet.quoted_status_id_str || tweet.quoted_status_result)
}

export type PostType = 'reply' | 'quote' | 'tweet'

export function postType(tweet: Tweet): PostType {
  return isReply(tweet) ? 'reply' : isQuote(tweet) ? 'quote' : 'tweet'
}

export function postTypeLabel(tweet: Tweet): string {
  const type = postType(tweet)
  return type === 'reply' ? 'Reply' : type === 'quote' ? 'Quote' : 'Post'
}

export function quotedScreenName(tweet: Tweet): string | undefined {
  const result = tweet.quoted_status_result?.result
  const quoted = result ? result.tweet || result : undefined
  const user = quoted?.core?.user_results?.result
  return user?.legacy?.screen_name || user?.core?.screen_name || undefined
}

export function postTypeTitle(tweet: Tweet): string {
  const type = postType(tweet)
  if (type === 'quote') {
    const name = quotedScreenName(tweet)
    return name ? `Quote (@${name})` : 'Quote'
  }
  if (type === 'reply') {
    return tweet.in_reply_to_screen_name ? `Reply (@${tweet.in_reply_to_screen_name})` : 'Reply'
  }
  return postTypeLabel(tweet)
}

export function describePosts(tweets: Tweet[]): string {
  let tweetsCount = 0
  let quotes = 0
  let replies = 0
  for (const tweet of tweets) {
    const type = postType(tweet)
    if (type === 'reply') replies += 1
    else if (type === 'quote') quotes += 1
    else tweetsCount += 1
  }
  const parts: string[] = []
  if (tweetsCount > 0) parts.push(`${tweetsCount} ${tweetsCount === 1 ? 'post' : 'posts'}`)
  if (quotes > 0) parts.push(`${quotes} ${quotes === 1 ? 'quote' : 'quotes'}`)
  if (replies > 0) parts.push(`${replies} ${replies === 1 ? 'reply' : 'replies'}`)
  return parts.join(', ')
}

export function readCookies(): Record<string, any> {
  let raw = ''
  try {
    raw = typeof document !== 'undefined' ? document.cookie || '' : ''
  } catch {
    return {}
  }
  if (!raw) return {}
  return raw.split(';').reduce<Record<string, any>>((result, entry) => {
    const [key, ...rest] = entry.trim().split('=')
    if (!key) return result
    let decodedKey = key
    let value = rest.join('=')
    try {
      decodedKey = decodeURIComponent(key)
      value = decodeURIComponent(value)
    } catch { /* ignore */ }
    try {
      result[decodedKey] = JSON.parse(value)
    } catch {
      result[decodedKey] = value
    }
    return result
  }, {})
}

export function copyToClipboard(text: string): Promise<boolean> {
  return (async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch { /* fall through */ }
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(area)
      return ok
    } catch {
      return false
    }
  })()
}

export function screenNameFromPath(path?: string): string | null {
  return profileHandleFromPath(path || window.location.pathname)
}

export function screenNameFromQuery(search?: string): string | null {
  try {
    const query = search ?? window.location.search
    if (!query) return null
    const redirect = new URLSearchParams(query).get('redirect_after_login')
    if (redirect && redirect.startsWith('/')) return screenNameFromPath(redirect)
  } catch { /* ignore */ }
  return null
}

export function currentScreenName(path?: string): string | null {
  return screenNameFromPath(path) || (path ? null : screenNameFromQuery())
}

export function isProtectedPath(path: string): boolean {
  if (isProtectedPlatformPath(path)) return true
  // X login flows with a redirect are a valid entry point for profile scan.
  return /^(i\/flow\/login|login)\b/.test(path.substring(1)) && !!screenNameFromQuery() ? false : false
}
