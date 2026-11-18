import {registerPlatformParsers, type TimelinePageResult} from './platform'
import type {Tweet, User} from './types'

/** Finds Instagram's timeline connection across query names (initial + pagination). */
function timelineConnection(payload: any): any {
  const data = payload?.data || {}
  const direct = data.xdt_api__v1__feed__user_timeline_graphql_connection
    || data.xdt_api__v1__feed__user_timeline_graphql_connection__unstable
    || data.user?.xdt_api__v1__feed__user_timeline_graphql_connection
  if (direct) return direct
  // Pagination queries use response-keyed names; find any connection-shaped node.
  const visit = (obj: any, depth: number): any => {
    if (!obj || typeof obj !== 'object' || depth > 5) return null
    if (Array.isArray(obj.edges) && obj.page_info) return obj
    for (const value of Object.values(obj)) {
      const found = visit(value, depth + 1)
      if (found) return found
    }
    return null
  }
  return visit(data, 0) || null
}

function mediaUrl(node: any): string | undefined {
  const videos = node?.video_versions
  if (Array.isArray(videos) && videos.length) {
    const best = videos.reduce((a: any, b: any) => ((b?.width || 0) > (a?.width || 0) ? b : a), videos[0])
    if (best?.url) return best.url
  }
  const images = node?.image_versions2?.candidates
  if (Array.isArray(images) && images.length) {
    const best = images.reduce((a: any, b: any) => ((b?.width || 0) > (a?.width || 0) ? b : a), images[0])
    if (best?.url) return best.url
  }
  return node?.display_url || undefined
}

function captionOf(node: any): string {
  const text = node?.caption?.text
  if (typeof text === 'string') return text
  const edges = node?.edge_media_to_caption?.edges
  if (Array.isArray(edges) && edges[0]?.node?.text) return edges[0].node.text
  return ''
}

/**
 * Normalizes one Instagram media node into the canonical Tweet shape.
 * Instagram's profile grid exposes likes/comments but not view counts, so
 * `view_count` stays 0 and the outlier score falls back to engagement
 * (see getOutlier in analytics.ts).
 */
export function normalizeInstagramNode(node: any, ownerId?: string): Tweet | undefined {
  const id = String(node?.pk || (typeof node?.id === 'string' ? node.id.split('_')[0] : '') || '')
  if (!/^\d+$/.test(id)) return undefined
  const taken = Number(node?.taken_at || node?.caption?.created_at || 0)
  if (!taken) return undefined

  const owner = node?.owner_id
  const authorId = String((owner && typeof owner === 'object' ? (owner.pk || owner.id) : owner) || node?.user?.pk || ownerId || '')
  const url = mediaUrl(node)
  const media = url ? [{
    id_str: id,
    media_url: url,
    media_url_https: url,
    type: node?.media_type === 2 ? 'video' : 'image',
    sizes: {large: {w: Number(node?.original_width) || 0, h: Number(node?.original_height) || 0}},
  }] : undefined

  return {
    id,
    platform: 'instagram',
    user_id_str: authorId,
    created_at: taken * 1000,
    full_text: captionOf(node),
    // Views are not part of Instagram's web profile payload.
    view_count: Number(node?.view_count || node?.play_count || 0) || 0,
    favorite_count: Number(node?.like_count ?? node?.edge_liked_by?.count ?? 0) || 0,
    retweet_count: 0,
    quote_count: 0,
    reply_count: Number(node?.comment_count ?? node?.edge_media_to_comment?.count ?? 0) || 0,
    bookmark_count: 0,
    entities: media ? {media} : undefined,
    // Preserve the shortcode so exports/URL building can use /p/<code>/.
    ...(node?.code ? {shortcode: node.code} : {}),
    ...(node?.product_type ? {product_type: node.product_type} : {}),
  } as Tweet
}

export function parseInstagramTimeline(payload: any, userId?: string): TimelinePageResult {
  const conn = timelineConnection(payload)
  if (!conn || !Array.isArray(conn.edges)) return {tweets: [], users: []}
  const tweets: Tweet[] = []
  const users: User[] = []
  const seen = new Set<string>()
  for (const edge of conn.edges) {
    const node = edge?.node
    if (!node) continue
    const tweet = normalizeInstagramNode(node, userId)
    if (!tweet || seen.has(tweet.id)) continue
    seen.add(tweet.id)
    tweets.push(tweet)
    const author = node.user || node.owner
    if (author?.pk || author?.id) {
      users.push(normalizeInstagramProfile({data: {user: author}})!)
    }
  }
  const cursor = conn.page_info?.end_cursor || undefined
  return {tweets, users: users.filter(Boolean), cursor}
}

export function normalizeInstagramProfile(payload: any): User | null {
  const raw = payload?.data?.user || payload?.user || payload
  const id = String(raw?.pk || raw?.id || '')
  const username = String(raw?.username || '')
  if (!id || !username) return null
  return {
    id,
    platform: 'instagram',
    uid: id,
    screen_name: username,
    name: String(raw.full_name || username),
    description: String(raw.biography || ''),
    followers_count: Number(raw.follower_count || raw.followers_count || 0) || 0,
    friends_count: Number(raw.following_count || 0) || 0,
    statuses_count: Number(raw.media_count || 0) || 0,
    profile_image_url_https: String(raw.profile_pic_url || raw.hd_profile_pic_url_info?.url || ''),
    verified: !!raw.is_verified,
    is_blue_verified: !!raw.is_verified,
    protected: !!raw.is_private,
    ...(raw.external_url ? {url: String(raw.external_url)} : {}),
  } as User
}

export function parseInstagramProfile(payload: any): User | null {
  return normalizeInstagramProfile(payload)
}

/** Register the parsers with the platform registry (call once at startup). */
export function installInstagramParsers(): void {
  registerPlatformParsers('instagram', {
    parseTimeline: parseInstagramTimeline,
    parseProfile: parseInstagramProfile,
  })
}

/** X parsers are registered from api.ts; keep the two in one place here. */
import {parseProfileTimeline as parseXTimeline} from './api'
import {cleanUser} from './db'
export function installAllPlatformParsers(): void {
  installInstagramParsers()
  registerPlatformParsers('x', {
    parseTimeline: (payload) => parseXTimeline(payload),
    parseProfile: (payload) => cleanUser(payload?.data?.user?.result) || null,
  })
}
