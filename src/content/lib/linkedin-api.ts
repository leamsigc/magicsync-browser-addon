import {registerPlatformParsers, type TimelinePageResult} from './platform'
import type {Tweet, User} from './types'

/**
 * LinkedIn serves activity feeds through an RSC (React Server Components)
 * payload from POST /flagship-web/in/<handle>/recent-activity/<tab>/.
 *
 * Post text lives in the component tree as string literals following the
 * `legacyControlName:"commentary_text"` marker. Metrics live in an SDUI state
 * store keyed by `urn:li:activity:<id>` (a snowflake whose top 41 bits are the
 * creation timestamp in ms).
 *
 * Impression counts are only rendered for the *author's own* posts, as
 * `<n> impressions` next to a "View analytics" link. On somebody else's
 * profile there is no view/impression data at all. We read those from the DOM
 * and fall back to `view_count = 0` (engagement-based scoring) elsewhere.
 */

interface DomPost {
  id: string
  impressions: number
  cardText: string
}

function decodeSnowflake(id: string): number {
  try {
    const ms = Number(BigInt(id) >> 22n)
    return Number.isFinite(ms) && ms > 1e12 && ms < Date.now() + 1e8 ? ms : 0
  } catch {
    return 0
  }
}

/** Largest intValue that follows a state key (the value can appear more than once). */
function intValueAfter(text: string, key: string): number {
  let from = 0
  let best = 0
  while (true) {
    const idx = text.indexOf(key, from)
    if (idx === -1) break
    const window = text.slice(idx, idx + 400)
    const m = window.match(/intValue":(\d+)/)
    if (m) best = Math.max(best, Number(m[1]))
    from = idx + key.length
  }
  return best
}

/** Post texts, in feed order, from the commentary_text component markers. */
function extractPostTexts(payload: string): string[] {
  const marker = '"legacyControlName":"commentary_text"'
  const texts: string[] = []
  let idx = 0
  while ((idx = payload.indexOf(marker, idx)) !== -1) {
    const after = payload.slice(idx, idx + 3000)
    const m = after.match(/children":\[null,"([^"\\]{10,})"\]/)
    if (m) texts.push(m[1])
    idx += marker.length
  }
  return texts
}

/** Activity ids in feed order (deduped, stable order of first appearance). */
function extractActivityIds(payload: string): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  const re = /urn:li:activity:(\d+)/g
  let m
  while ((m = re.exec(payload)) !== null) {
    if (!seen.has(m[1])) { seen.add(m[1]); ids.push(m[1]) }
  }
  return ids
}

/**
 * Reads impression counts from the rendered feed. LinkedIn renders
 * `<n> impressions` inside each post's "View analytics" link, which also
 * carries the activity id. Only the author sees these.
 */
function extractDomPosts(): DomPost[] {
  if (typeof document === 'undefined') return []
  const links = document.querySelectorAll('a[href*="/analytics/post-summary/urn:li:activity:"]')
  const posts: DomPost[] = []
  const seen = new Set<string>()
  for (const link of Array.from(links)) {
    const href = link.getAttribute('href') || ''
    const id = href.match(/urn:li:activity:(\d+)/)?.[1]
    if (!id || seen.has(id)) continue
    seen.add(id)
    const label = link.textContent || ''
    const impressions = Number((label.match(/([\d,]+)\s*impressions/i)?.[1] || '0').replace(/,/g, '')) || 0
    // Walk up to the smallest container that holds the whole post card.
    let card: Element | null = link
    let cardText = ''
    for (let i = 0; i < 12 && card; i += 1) {
      const t = (card.textContent || '').trim()
      if (t.length > 150 && /Feed post/i.test(t)) { cardText = t; break }
      card = card.parentElement
    }
    posts.push({id, impressions, cardText})
  }
  return posts
}

function reactionTotal(payload: string, urn: string): number {
  let total = 0
  const types = ['LIKE', 'PRAISE', 'EMPATHY', 'INTEREST', 'APPRECIATION', 'ENTERTAINMENT', 'SUPER_LIKE']
  for (const type of types) {
    total += intValueAfter(payload, `ReactionType_${type}_${urn}`)
  }
  // Some payload shapes expose a single aggregate key instead.
  if (!total) total = intValueAfter(payload, `reactionsCount-${urn}`)
  return total
}

export function parseLinkedInTimeline(payload: any, userId?: string): TimelinePageResult {
  const text = typeof payload === 'string' ? payload : (payload?.text || '')
  if (!text || text.length < 1000) return {tweets: [], users: []}

  const texts = extractPostTexts(text)
  const domPosts = extractDomPosts()
  const authorId = String(userId || '')
  const tweets: Tweet[] = []

  interface Row { id: string; impressions: number; fullText: string }
  const rows: Row[] = []

  if (domPosts.length) {
    // Own profile: the DOM gives us authoritative ids + impression counts.
    // Match each card to its RSC text by content so ids and text stay aligned.
    for (const post of domPosts) {
      let fullText = ''
      for (const t of texts) {
        const probe = t.slice(0, 24)
        if (probe && post.cardText.includes(probe)) { fullText = t; break }
      }
      rows.push({id: post.id, impressions: post.impressions, fullText})
    }
  } else {
    // Other people's profiles: no analytics/impression data in the DOM.
    const ids = extractActivityIds(text)
    ids.forEach((id, i) => rows.push({id, impressions: 0, fullText: texts[i] || ''}))
  }

  for (const row of rows) {
    const createdAt = decodeSnowflake(row.id)
    if (!createdAt) continue
    const urn = `urn:li:activity:${row.id}`
    tweets.push({
      id: row.id,
      platform: 'linkedin',
      user_id_str: authorId,
      created_at: createdAt,
      full_text: row.fullText,
      view_count: row.impressions,
      favorite_count: reactionTotal(text, urn),
      retweet_count: intValueAfter(text, `repostCount-${urn}`),
      quote_count: 0,
      reply_count: intValueAfter(text, `commentCount-${urn}`),
      bookmark_count: 0,
    })
  }
  return {tweets, users: []}
}

/** Author info is not part of the activity payload; the handle comes from the URL. */
export function parseLinkedInProfile(payload: any): User | null {
  return null
}

export function installLinkedInParsers(): void {
  registerPlatformParsers('linkedin', {
    parseTimeline: parseLinkedInTimeline,
    parseProfile: parseLinkedInProfile,
  })
}
