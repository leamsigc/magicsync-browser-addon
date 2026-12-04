import type {RateLimit, Tweet, User} from './types'

/** Platforms we support now, plus the ones the roadmap calls out. */
export type PlatformId = 'x' | 'instagram' | 'facebook' | 'linkedin'

export interface TimelinePageResult {
  tweets: Tweet[]
  users: User[]
  cursor?: string
}

export interface PlatformAdapter {
  id: PlatformId
  label: string
  matchesHost(hostname: string): boolean
  /** Extract the profile handle from a pathname, or null on non-profile pages. */
  profileHandleFromPath(pathname: string): string | null
  isProtectedPath(pathname: string): boolean
  /** Audience-facing URL for a post and for a profile. */
  buildPostUrl(handle: string, postId: string): string
  buildProfileUrl(handle: string): string
  /** Parse a captured GraphQL response into the canonical tweet/user shape. */
  isTimelineOp(op: string): boolean
  isProfileOp(op: string): boolean
  parseTimeline(payload: any, userId?: string): TimelinePageResult
  parseProfile(payload: any): User | null
  /** True if this platform can make its own paginated requests from the tab. */
  supportsActiveSync: boolean
  extractRateLimit?(headers: Headers): RateLimit | undefined
}

// ---------- X ----------

const X_RESERVED = new Set([
  '', 'messages', 'i', 'home', 'explore', 'settings', 'search', 'notifications', 'compose',
  'twitter', 'jobs', 'lists', 'bookmarks', 'communities', 'hashtag', 'tos', 'privacy',
  'login', 'signup', 'logout',
])

function xHandleFromPath(pathname: string): string | null {
  const first = pathname.substring(1).split('/')[0]?.split('?')[0]?.trim()
  if (!first || X_RESERVED.has(first.toLowerCase())) return null
  return /^[a-z0-9_]{1,15}$/i.test(first) ? first : null
}

const X_TIMELINE_OPS = new Set([
  'UserOriginalsTimeline', 'UserTweets', 'UserTweetsAndReplies', 'UserRepliesTimeline',
  'UserHighlightsTweets', 'UserMedia', 'UserPhotoTimeline', 'UserVideoTimeline', 'UserArticlesTweets',
])

// ---------- Instagram ----------

const IG_RESERVED = new Set([
  '', 'p', 'reel', 'reels', 'tv', 'explore', 'accounts', 'direct', 'settings', 'stories',
  '网易', 'about', 'legal', 'privacy', 'terms', 'developer', 'business', 'creator', 'help',
])

function igHandleFromPath(pathname: string): string | null {
  const first = pathname.substring(1).split('/')[0]?.split('?')[0]?.trim()
  if (!first || IG_RESERVED.has(first.toLowerCase())) return null
  return /^[a-z0-9._]{1,30}$/i.test(first) ? first : null
}

const IG_TIMELINE_OPS = new Set([
  'PolarisProfilePostsQuery',
  'PolarisProfilePostsTabbedContentQuery',
  'PolarisProfilePostsTabContentQuery_connection',
  'PolarisProfilePostsTabContentQuery',
  'PolarisProfileReelsTabbedContentQuery',
])
const IG_PROFILE_OPS = new Set(['PolarisProfilePageContentQuery', 'PolarisProfileRootQuery', 'PolarisProfileRootContentQuery'])

// ---------- Facebook / LinkedIn (scaffolds for the roadmap) ----------

function genericHandleFromPath(pathname: string): string | null {
  const first = pathname.substring(1).split('/')[0]?.split('?')[0]?.trim()
  return first && /^[a-z0-9._-]{1,50}$/i.test(first) ? first : null
}

const notConfiguredPage: TimelinePageResult = {tweets: [], users: []}

// ---------- Registry ----------

const adapters: Record<PlatformId, PlatformAdapter> = {
  x: {
    id: 'x',
    label: 'X',
    matchesHost: (h) => /(^|\.)(twitter|x)\.com$/.test(h),
    profileHandleFromPath: xHandleFromPath,
    isProtectedPath: (p) => /^(oauth\/|messages|account|settings|i\/premium_sign_up|i\/oauth2|i\/flow|i\/report|i\/safety|i\/list|i\/chat|compose|i\/foundmedia|search-advanced|i\/grok)/.test(p.substring(1))
      || /\/(video|photo)\/\d$/.test(p)
      || /\/(header_photo|analytics)$/.test(p),
    buildPostUrl: (handle, postId) => `https://x.com/${handle}/status/${postId}`,
    buildProfileUrl: (handle) => `https://x.com/${handle}`,
    isTimelineOp: (op) => X_TIMELINE_OPS.has(op),
    isProfileOp: (op) => op === 'UserByScreenName' || op === 'UserByRestId' || op === 'ProfileSpotlightsQuery',
    // Filled in by api.ts to avoid a circular import at module init.
    parseTimeline: () => notConfiguredPage,
    parseProfile: () => null,
    supportsActiveSync: true,
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram',
    matchesHost: (h) => /(^|\.)instagram\.com$/.test(h),
    profileHandleFromPath: igHandleFromPath,
    isProtectedPath: (p) => /^(accounts|direct|settings|explore|reels|p|reel|stories)(\/|$)/.test(p.substring(1)),
    buildPostUrl: (handle, postId) => `https://www.instagram.com/p/${postId}/`,
    buildProfileUrl: (handle) => `https://www.instagram.com/${handle}/`,
    isTimelineOp: (op) => IG_TIMELINE_OPS.has(op),
    isProfileOp: (op) => IG_PROFILE_OPS.has(op),
    parseTimeline: () => notConfiguredPage,
    parseProfile: () => null,
    // Instagram's web GraphQL needs fb_dtsg/lsd/jazoest from a live request;
    // passive capture works without them, so active sync is deliberately off.
    supportsActiveSync: false,
  },
  facebook: {
    id: 'facebook',
    label: 'Facebook',
    matchesHost: (h) => /(^|\.)facebook\.com$/.test(h),
    profileHandleFromPath: genericHandleFromPath,
    isProtectedPath: (p) => /^(settings|marketplace|groups|games|ads|help)(\/|$)/.test(p.substring(1)),
    buildPostUrl: (handle, postId) => `https://www.facebook.com/reel/${postId}/`,
    buildProfileUrl: (handle) => `https://www.facebook.com/${handle}/`,
    isTimelineOp: (op) => op === 'FacebookReels' || op === 'FacebookReelsPage',
    isProfileOp: () => false,
    parseTimeline: () => notConfiguredPage,
    parseProfile: () => null,
    supportsActiveSync: false,
  },
  linkedin: {
    id: 'linkedin',
    label: 'LinkedIn',
    matchesHost: (h) => /(^|\.)linkedin\.com$/.test(h),
    profileHandleFromPath: (p) => {
      const m = p.match(/^\/in\/([^/?#]+)/)
      return m ? decodeURIComponent(m[1]) : null
    },
    isProtectedPath: (p) => /^(feed|messaging|notifications|jobs|mynetwork|settings)(\/|$)/.test(p.substring(1)),
    buildPostUrl: (handle, postId) => `https://www.linkedin.com/feed/update/${postId}/`,
    buildProfileUrl: (handle) => `https://www.linkedin.com/in/${handle}/`,
    isTimelineOp: (op) => op === 'LinkedInActivity' || op === 'LinkedInActivityPage',
    isProfileOp: () => false,
    parseTimeline: () => notConfiguredPage,
    parseProfile: () => null,
    supportsActiveSync: false,
  },
}

/** Wire platform-specific parsers without creating an import cycle. */
export function registerPlatformParsers(id: PlatformId, parsers: Pick<PlatformAdapter, 'parseTimeline' | 'parseProfile'>): void {
  adapters[id] = {...adapters[id], ...parsers}
}

let cached: PlatformAdapter | undefined

export function detectPlatform(): PlatformAdapter {
  if (cached) return cached
  const host = typeof location !== 'undefined' ? location.hostname : ''
  cached = (Object.keys(adapters) as PlatformId[]).map((id) => adapters[id]).find((a) => a.matchesHost(host)) || adapters.x
  return cached
}

export function getPlatform(id: PlatformId): PlatformAdapter {
  return adapters[id]
}

export function allPlatforms(): PlatformAdapter[] {
  return Object.values(adapters)
}

export function profileHandleFromPath(path?: string): string | null {
  const p = path ?? (typeof location !== 'undefined' ? location.pathname : '')
  return detectPlatform().profileHandleFromPath(p)
}

export function isProtectedPlatformPath(path: string): boolean {
  return detectPlatform().isProtectedPath(path)
}
