import {registerPlatformParsers, type TimelinePageResult} from './platform'
import type {Tweet, User} from './types'

/**
 * Facebook profile reels come from two places:
 *  1. The first page is server-rendered into Relay `application/json` scripts
 *     (no network request) — handled by parseFacebookSsr().
 *  2. Scrolling fetches ProfileCometAppCollectionReelsRendererPaginationQuery,
 *     a batched newline-delimited JSON response — handled by parseFacebookReels().
 *
 * Both paths feed the same buildTweets(), so the table and hover cards always get
 * the same normalized shape, including the playable video URL + thumbnail.
 */

interface Stats { likes: number; comments: number; shares: number }

function parseCount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string') return 0
  const m = value.trim().replace(/,/g, '').match(/^([\d.]+)\s*([KMB])?$/i)
  if (!m) return 0
  const n = parseFloat(m[1])
  if (!Number.isFinite(n)) return 0
  const mult = m[2] ? ({K: 1e3, M: 1e6, B: 1e9} as Record<string, number>)[m[2].toUpperCase()] || 1 : 1
  return Math.round(n * mult)
}

/** Pulls likes/comments/shares out of any object shaped like a feedback node. */
function readStats(obj: any): Stats | null {
  const videoId = obj?.video?.id
  if (!videoId) return null
  const feedback = obj?.fb_reel_react_button?.story?.feedback || obj?.feedback
  if (!feedback && !obj?.feedback) return null
  const f = feedback || {}
  return {
    likes: parseCount(f.unified_reactors?.count ?? f.likers?.count),
    comments: parseCount(obj?.feedback?.total_comment_count),
    shares: parseCount(obj?.feedback?.share_count_reduced),
  }
}

function mergeStats(map: Map<string, Stats>, obj: any): void {
  const s = readStats(obj)
  if (!s) return
  const id = String(obj.video.id)
  const prev = map.get(id)
  if (!prev) { map.set(id, s); return }
  prev.likes = Math.max(prev.likes, s.likes)
  prev.comments = Math.max(prev.comments, s.comments)
  prev.shares = Math.max(prev.shares, s.shares)
}

/** Builds the media array used by the hover card (video + poster thumbnail). */
function mediaOf(mediaObj: any, id: string): Tweet['entities'] {
  if (!mediaObj) return undefined
  const thumbnail = String(mediaObj.image?.uri || mediaObj.first_frame_thumbnail?.uri || '')
  const progressive = mediaObj.videoDeliveryResponseFragment?.videoDeliveryResponseResult?.progressive_urls
  const video = Array.isArray(progressive) ? String(progressive[0]?.progressive_url || '') : ''
  if (!video && !thumbnail) return undefined
  return {
    media: [{
      id_str: id,
      media_key: id,
      media_url: thumbnail,
      media_url_https: video || thumbnail,
      url: video || thumbnail,
      type: video ? 'video' : 'image',
      ...(video ? {video_info: {variants: [{url: video, content_type: 'video/mp4'}]}} : {}),
    }],
  }
}

function buildTweets(edges: any[], stats: Map<string, Stats>, authorId: string): Tweet[] {
  const tweets: Tweet[] = []
  const seen = new Set<string>()
  for (const edge of edges) {
    const node = edge?.profile_reel_node?.node || edge?.node
    if (!node) continue
    const id = String(node.video?.id || node.post_id || '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    const created = Number(node.creation_time) * 1000
    if (!created || !Number.isFinite(created)) continue
    const s = stats.get(id) || {likes: 0, comments: 0, shares: 0}
    const media = node.attachments?.[0]?.media
    tweets.push({
      id,
      platform: 'facebook',
      user_id_str: authorId,
      created_at: created,
      full_text: String(node.message?.text || ''),
      view_count: parseCount(media?.play_count_reduced),
      favorite_count: s.likes,
      retweet_count: s.shares,
      quote_count: 0,
      reply_count: s.comments,
      bookmark_count: 0,
      entities: mediaOf(media, id),
      ...(node.post_id ? {post_id: String(node.post_id)} : {}),
    })
  }
  return tweets
}

/** GraphQL batched-response parser (used on scroll pagination). */
export function parseFacebookReels(payload: any, userId?: string): TimelinePageResult {
  const text = typeof payload === 'string' ? payload : (payload?.text || '')
  if (!text || text.length < 500) return {tweets: [], users: []}
  let edges: any[] = []
  const stats = new Map<string, Stats>()
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    if (!edges.length && line.includes('aggregated_fb_shorts":{"edges')) {
      try { edges = JSON.parse(line)?.data?.node?.aggregated_fb_shorts?.edges || [] } catch { /* ignore */ }
      continue
    }
    if (line.includes('"feedback"') && line.includes('"video"')) {
      try { mergeStats(stats, JSON.parse(line)?.data) } catch { /* ignore */ }
    }
  }
  if (!edges.length) return {tweets: [], users: []}
  let cursor: string | undefined
  for (const edge of edges) {
    if (edge?.cursor && typeof edge.cursor === 'string') { cursor = edge.cursor; break }
  }
  return {tweets: buildTweets(edges, stats, String(userId || '')), users: [], cursor}
}

/** Server-rendered Relay scripts parser (used for the first, initial page). */
export function parseFacebookSsr(scripts: string[], userId?: string): TimelinePageResult {
  let edges: any[] = []
  const stats = new Map<string, Stats>()
  const walk = (obj: any, depth: number): void => {
    if (depth > 30 || !obj || typeof obj !== 'object') return
    if (Array.isArray(obj)) { for (const v of obj) walk(v, depth + 1); return }
    if (obj.aggregated_fb_shorts?.edges?.length && !edges.length) edges = obj.aggregated_fb_shorts.edges
    mergeStats(stats, obj)
    for (const v of Object.values(obj)) walk(v, depth + 1)
  }
  for (const text of scripts) {
    if (!text || text.length < 500) continue
    try { walk(JSON.parse(text), 0) } catch { /* ignore */ }
  }
  return {tweets: buildTweets(edges, stats, String(userId || '')), users: []}
}

export function parseFacebookProfile(payload: any): User | null {
  return null
}

export function installFacebookParsers(): void {
  registerPlatformParsers('facebook', {
    parseTimeline: parseFacebookReels,
    parseProfile: parseFacebookProfile,
  })
}
