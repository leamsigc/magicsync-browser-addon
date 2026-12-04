import {
  bulkPutTweets,
  cleanTweet,
  cleanUser,
  deleteUnseenTweetsInRange,
  findUser,
  getTimelineCoverage,
  getTweetsInRange,
  insertUsers,
  putTimelineCoverage,
  reconcileGuestTopTweets,
  saveTweetsAndCoverage,
} from './db'
import {fetchTimelinePage, normalizeUser, parseProfileTimeline, TIMELINE_OPS, unwrapVisibility, updateQueryIds} from './api'
import {getAppProps, getFetchLimit as fetchLimit, updateAppProps} from './store'
import {currentScreenName, isQuote, isReply, isRetweet} from './format'
import {detectPlatform, getPlatform} from './platform'
import {installAllPlatformParsers} from './instagram-api'
import {installLinkedInParsers} from './linkedin-api'
import {installFacebookParsers, parseFacebookSsr} from './facebook-api'
import type {GraphQLMessage, RateLimit, ScanPayload, TimelineCoverage, Tweet, User} from './types'

installAllPlatformParsers()
installLinkedInParsers()
installFacebookParsers()

export const PASSIVE_USER_EVENT = 'ms-passive-user'
export const PASSIVE_TWEETS_EVENT = 'ms-passive-tweets'
export const REFRESH_DATA_EVENT = 'ms:refresh-data'
export const OPEN_PANEL_EVENT = 'ms:open-panel'

/** Facebook server-renders the first reels page into Relay JSON scripts. */
export function captureFacebookSsr(): void {
  if (detectPlatform().id !== 'facebook' || typeof document === 'undefined') return
  const handle = currentScreenName()
  if (!handle) return
  try {
    const scripts = Array.from(document.querySelectorAll('script[type="application/json"]'))
      .map((s) => s.textContent || '')
      .filter((t) => t.includes('aggregated_fb_shorts'))
    if (!scripts.length) return
    const page = parseFacebookSsr(scripts, handle)
    if (!page.tweets.length) return
    void saveCapturedTweets(page.tweets, undefined, {op: 'FacebookReelsSsr', userId: handle})
      .then(() => window.dispatchEvent(new CustomEvent(PASSIVE_TWEETS_EVENT, {detail: page})))
      .catch(() => {})
  } catch { /* ignore */ }
}

export function triggerOpenPanel(): void {
  window.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT))
}

// Data capture is inert until the user opens the panel. The page-world
// listener still watches the network (cheap), but nothing is parsed, stored or
// published while the panel is collapsed.
let captureEnabled = false
export function enableCapture(): void {
  if (captureEnabled) return
  captureEnabled = true
  try { window.postMessage({caller: '__x__', type: 'enable_capture'}, location.origin) } catch { /* ignore */ }
  captureFacebookSsr()
}

const TIMELINE_OPS_SET = new Set([
  'UserOriginalsTimeline', 'UserTweets', 'UserTweetsAndReplies', 'UserRepliesTimeline',
  'UserHighlightsTweets', 'UserMedia', 'UserPhotoTimeline', 'UserVideoTimeline', 'UserArticlesTweets',
])
const REPLY_OPS = new Set(['UserOriginalsTimeline', 'UserTweets', 'UserTweetsAndReplies'])
const seenMessages = new Set<string>()

// ---- Passive GraphQL capture ----

/** Installs the page-level listener that receives captured GraphQL payloads. */
export function installGqlListener(): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.origin !== location.origin) return
    const data = event.data
    if (!data || typeof data !== 'object' || data.caller !== '__x_gql__') return
    handleGqlMessage(data as GraphQLMessage)
  }
  window.addEventListener('message', onMessage)
  try {
    window.postMessage({caller: '__x__', type: 'drain_gql'}, location.origin)
  } catch { /* ignore */ }
  return () => window.removeEventListener('message', onMessage)
}

function handleGqlMessage(message: GraphQLMessage): void {
  if (!captureEnabled) return
  const platform = message.platform || detectPlatform().id
  const adapter = getPlatform(platform)
  if (platform === 'x') updateQueryIds(message.op, message.queryId)
  if (message.limit && adapter.isTimelineOp(message.op)) {
    const log = getAppProps().requestLog || {}
    updateAppProps({requestLog: {...log, [`${platform}:${message.op}`]: {limit: message.limit}}})
  }
  if (!message.text) return
  const fingerprint = `${platform}:${message.op}:${message.text.length}:${message.text.slice(0, 64)}:${message.text.slice(-64)}`
  if (seenMessages.has(fingerprint)) return
  if (seenMessages.size > 200) seenMessages.clear()
  seenMessages.add(fingerprint)

  // LinkedIn activity feeds arrive as an RSC (React Server Components) stream,
  // not JSON. Its parser consumes the raw text, so skip JSON.parse for it.
  let payload: any
  if (platform === 'linkedin' || platform === 'facebook') {
    // LinkedIn streams RSC; Facebook GraphQL batches newline-delimited JSON.
    payload = message.text
  } else {
    try {
      payload = JSON.parse(message.text)
    } catch {
      return
    }
  }

  try {
    if (platform === 'x') {
      normalizeUser(payload)
      unwrapVisibility(payload)
    }

    // LinkedIn's activity payload has no author profile data. Synthesize a
    // stable User from the handle in the URL so the profile can be resolved
    // and captured posts can be associated with it.
    if ((platform === 'linkedin' || platform === 'facebook') && message.requestUsername) {
      const handle = message.requestUsername
      const synthetic: User = {
        id: handle,
        uid: handle,
        platform,
        screen_name: handle,
        name: handle,
      }
      insertUsers([synthetic]).catch(() => {})
      window.dispatchEvent(new CustomEvent(PASSIVE_USER_EVENT, {detail: synthetic}))
    }

    if (adapter.isProfileOp(message.op)) {
      const user = adapter.parseProfile(payload)
      if (user?.id && user?.screen_name) {
        insertUsers([user])
        window.dispatchEvent(new CustomEvent(PASSIVE_USER_EVENT, {detail: user}))
      }
      return
    }
    if (platform === 'x' && (message.op === 'UsersByRestIds' || message.op === 'UsersByScreenNames')) {
      const entries = Array.isArray(payload.data?.users) ? payload.data.users : []
      const users = entries.map((entry: any) => entry?.result).filter(Boolean).map(cleanUser).filter(Boolean)
      insertUsers(users)
      for (const user of users) {
        if (user?.id && user?.screen_name) window.dispatchEvent(new CustomEvent(PASSIVE_USER_EVENT, {detail: user}))
      }
      return
    }
    if (adapter.isTimelineOp(message.op)) {
      const processTimeline = () => {
        try {
          const page = adapter.parseTimeline(payload, message.userId || message.requestUserId || message.requestUsername)
          for (const user of page.users) {
            if (user?.id && user?.screen_name) window.dispatchEvent(new CustomEvent(PASSIVE_USER_EVENT, {detail: user}))
          }
          if (page.tweets.length > 0) {
            const pageWithPlatform = {...page, tweets: page.tweets.map((t) => ({...t, platform}))}
            const author = page.users.find((user) => user.id === (message.userId || message.requestUserId || message.requestUsername))
            saveCapturedTweets(pageWithPlatform.tweets, page.cursor, {
              op: message.op,
              userId: message.userId || message.requestUserId || message.requestUsername,
              requestCursor: message.requestCursor,
              pinnedIds: author?.pinned_tweet_ids_str || [],
            }).then(() => {
              window.dispatchEvent(new CustomEvent(PASSIVE_TWEETS_EVENT, {detail: pageWithPlatform}))
            }).catch((error) => console.warn('[passiveCapture] save failed:', error))
          }
        } catch { /* ignore */ }
      }
      // LinkedIn's parser reads impression counts from the rendered feed.
      // On a cold page load React can take several seconds to paint the RSC
      // stream, so run once early (no DOM stats yet) and again later to fill
      // in views for the current user's own posts. bulkPutTweets overwrites by
      // id, so the second pass upgrades the stored rows in place.
      if (platform === 'linkedin') {
        setTimeout(processTimeline, 600)
        setTimeout(processTimeline, 3500)
      } else if (platform === 'facebook') {
        // Parsing a multi-megabyte batched response is deferred so it never
        // runs inside the network message handler during scrolling.
        setTimeout(processTimeline, 50)
      } else processTimeline()
    }
  } catch { /* ignore */ }
}

/** Oldest visible timestamp for a page, ignoring pinned and retweeted posts. */
function oldestRelevant(tweets: Tweet[], pinnedIds: string[]): number | undefined {
  const pinned = new Set(pinnedIds)
  for (const tweet of tweets) {
    if (tweet.retweeted_status_id_str) pinned.add(tweet.retweeted_status_id_str)
  }
  const conversations = new Map<string, number>()
  for (const tweet of tweets) {
    if (pinned.has(tweet.id)) continue
    const key = tweet.conversation_id_str || tweet.id
    conversations.set(key, Math.max(conversations.get(key) ?? tweet.created_at, tweet.created_at))
  }
  return conversations.size ? Math.min(...conversations.values()) : undefined
}

function earliest(tweets: Tweet[], pinnedIds: string[]): number | undefined {
  return oldestRelevant(tweets, pinnedIds)
}

async function saveCapturedTweets(tweets: Tweet[], cursor: string | undefined, meta: {op: string; userId?: string; requestCursor?: string; pinnedIds?: string[]}): Promise<void> {
  await bulkPutTweets(tweets)
  const {userId, requestCursor} = meta
  if (!userId || !REPLY_OPS.has(meta.op)) return
  const oldest = earliest(tweets, meta.pinnedIds || [])
  if (oldest === undefined) return
  const coverage = await getTimelineCoverage(userId).catch(() => undefined)
  const now = Date.now()
  if (!requestCursor) {
    if (!coverage) {
      await putTimelineCoverage({user_id: userId, newest: now, oldest, cursor, complete: false})
      return
    }
    if (oldest > coverage.newest) return
    const extend = !coverage.complete && oldest < coverage.oldest && !!cursor
    await putTimelineCoverage({
      ...coverage,
      newest: now,
      oldest: extend ? oldest : coverage.oldest,
      cursor: extend ? cursor : coverage.cursor,
    })
    return
  }
  if (coverage && !coverage.complete && cursor && coverage.cursor === requestCursor) {
    await putTimelineCoverage({...coverage, oldest: Math.min(coverage.oldest, oldest), cursor})
  }
}

/** Applies X-page layout tweaks (hide sidebar / chat drawer) and theme variable. */
export function installBodyTweaks(): () => void {
  const THEME_BG: Record<string, string> = {dark: '#0a0a0c', dim: '#15202b', light: '#ffffff'}
  const apply = () => {
    const props = getAppProps()
    document.body.classList.toggle('__hsb', !!props.isHideSidebar)
    document.body.classList.toggle('__hcb', !!props.hideChatbox)
    const root = document.documentElement
    if (root) {
      const theme = props.theme || 'system'
      let effective = theme
      if (theme === 'system') {
        const bg = window.getComputedStyle(document.body).backgroundColor
        effective = bg === 'rgb(21, 32, 43)' ? 'dim' : bg === 'rgb(255, 255, 255)' ? 'light' : 'dark'
      }
      root.style.setProperty('--xo-theme-bg', THEME_BG[effective] || THEME_BG.dark)
    }
  }
  apply()
  const observer = new MutationObserver(() => apply())
  observer.observe(document.body, {attributes: true, attributeFilter: ['class', 'style']})
  return () => observer.disconnect()
}

// ---- Rate limit bookkeeping ----

function pickOperation(pages: number) {
  const minimum = pages === 0 ? 2 : 10
  const log = getAppProps().requestLog || {}
  for (const operation of TIMELINE_OPS) {
    const limit = log[operation.operationName]?.limit
    if (!limit || !fetchLimit(limit, {minRemain: minimum}).limitReached) return operation
  }
  return null
}

export function limitStatus(): {limited: boolean; resetMinutes: number} {
  const log = getAppProps().requestLog || {}
  let soonest = Infinity
  for (const operation of TIMELINE_OPS) {
    const limit = log[operation.operationName]?.limit
    if (!limit) return {limited: false, resetMinutes: 0}
    const {limitReached, expired} = fetchLimit(limit, {minRemain: 2})
    if (!limitReached) return {limited: false, resetMinutes: 0}
    if (expired > 0 && expired < soonest) soonest = expired
  }
  return {limited: true, resetMinutes: Number.isFinite(soonest) ? Math.max(1, Math.ceil(soonest)) : 5}
}

function logLimit(operation: string, limit?: RateLimit): void {
  const log = getAppProps().requestLog || {}
  updateAppProps({requestLog: {...log, [operation]: {limit}}})
}

// ---- Community cache (share public scans with the background ingest API) ----

const deletedIds = new Map<string, Set<string>>()
const syncedRanges = new Map<string, {fromMs: number; toMs: number; includesReplies: boolean}>()
const lastPublished = new Map<string, string>()
const MAX_DELETED = 1000
const MAX_TWEETS = 1000

function shareEnabled(): boolean {
  return getAppProps().shareCommunityCache !== false
}

function trackDeleted(userId: string, ids: string[]): void {
  if (!userId) return
  let set = deletedIds.get(userId)
  for (const id of ids) {
    if (!id || !/^\d{10,25}$/.test(id)) continue
    if (!set) {
      set = new Set()
      deletedIds.set(userId, set)
    }
    if (set.size < MAX_DELETED) set.add(id)
  }
}

function trackRange(userId: string, range: {fromMs: number; toMs: number; includesReplies: boolean}): void {
  if (!userId || !(range.toMs > range.fromMs)) return
  const existing = syncedRanges.get(userId)
  if (!existing) {
    syncedRanges.set(userId, {...range})
    return
  }
  syncedRanges.set(userId, {
    fromMs: Math.min(existing.fromMs, range.fromMs),
    toMs: Math.max(existing.toMs, range.toMs),
    includesReplies: existing.includesReplies && range.includesReplies,
  })
}

function fingerprint(tweets: Tweet[], deleted: string[], range?: {fromMs: number; toMs: number; includesReplies: boolean}): string {
  let hash = 2166136261
  for (const tweet of tweets) {
    const text = `${tweet.id}:${tweet.view_count || 0}|`
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i)
      hash = Math.imul(hash, 16777619)
    }
  }
  return `${tweets.length}:${hash >>> 0}:${deleted.join(',')}:${range ? `${range.fromMs}-${range.toMs}-${range.includesReplies ? 1 : 0}` : ''}`
}

/** Reads a cached profile + tweets from the background (shared community cache). */
export async function getCachedProfile(screenName: string): Promise<{profile?: any; tweets: Tweet[]} | null> {
  const name = screenName.replace(/^@/, '').trim()
  const platform = detectPlatform().id
  const handleOk = platform === 'linkedin'
    ? /^[A-Za-z0-9-]{1,100}$/.test(name)
    : platform === 'instagram' ? /^[A-Za-z0-9._]{1,30}$/.test(name) : /^[A-Za-z0-9_]{1,15}$/.test(name)
  if (!handleOk || typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return null
  try {
    const response = await new Promise<any>((resolve) => {
      const timer = setTimeout(() => resolve(null), 4500)
      try {
        chrome.runtime.sendMessage({type: 'ms:get-profile', screenName: name, platform: detectPlatform().id}, (answer: any) => {
          clearTimeout(timer)
          if (chrome.runtime.lastError) {
            resolve(null)
            return
          }
          resolve(answer || null)
        })
      } catch {
        clearTimeout(timer)
        resolve(null)
      }
    })
    if (!response) return null
    const profile = response.profile ? normalizeCachedProfile(response.profile) : null
    const tweets = Array.isArray(response.tweets)
      ? response.tweets.map((tweet: any) => normalizeCachedTweet(tweet, profile?.id || '')).filter((tweet: Tweet) => tweet.id && tweet.created_at)
      : []
    return !profile && !tweets.length ? null : {profile: profile || undefined, tweets}
  } catch {
    return null
  }
}

function normalizeCachedProfile(profile: any): any | null {
  if (!profile?.id || !profile?.screen_name) return null
  return {
    id: String(profile.id),
    platform: detectPlatform().id,
    uid: String(profile.id),
    screen_name: String(profile.screen_name),
    name: String(profile.name || profile.screen_name),
    description: String(profile.description || ''),
    followers_count: Number(profile.followers_count) || 0,
    friends_count: Number(profile.friends_count) || 0,
    statuses_count: Number(profile.statuses_count) || 0,
    profile_image_url_https: String(profile.avatar_url || ''),
    verified: !!profile.verified,
    is_blue_verified: !!profile.verified,
  }
}

function normalizeCachedTweet(tweet: any, userId: string): Tweet {
  return {
    id: String(tweet.id || ''),
    platform: detectPlatform().id,
    created_at: Number(tweet.created_at) || 0,
    full_text: typeof tweet.full_text === 'string' ? tweet.full_text : '',
    user_id_str: userId,
    favorite_count: Number(tweet.likes) || 0,
    retweet_count: Number(tweet.reposts) || 0,
    reply_count: Number(tweet.replies) || 0,
    quote_count: Number(tweet.quotes) || 0,
    bookmark_count: Number(tweet.bookmarks) || 0,
    view_count: Number(tweet.views) || 0,
    in_reply_to_status_id_str: tweet.is_reply ? '1' : undefined,
    is_quote_status: !!tweet.is_quote,
    guest_top: !!tweet.is_guest_top,
    lang: tweet.lang || undefined,
    quick_promote_eligibility: tweet.quick_promote_eligibility ? {eligibility: tweet.quick_promote_eligibility} : undefined,
  }
}

/** Publishes locally-stored public posts for a signed-in user to the shared cache. */
export async function publishLocalScan(user: User): Promise<void> {
  if (!shareEnabled() || user.protected) return
  const id = user.uid || user.id_str || user.id
  if (!id) return
  try {
    const tweets = await getTweetsInRange(id, 0, Infinity)
    const hasDeleted = (deletedIds.get(id)?.size || 0) > 0
    if (tweets.length || hasDeleted) await publishScan(user, tweets)
  } catch { /* ignore */ }
}

export async function publishScan(user: User, tweets: Tweet[]): Promise<void> {
  if (!shareEnabled() || user.protected || typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return
  const platform = user.platform || detectPlatform().id
  const screenName = (user.screen_name || '').replace(/^@/, '').trim()
  const id = user.uid || user.id_str || user.id
  // X handles: 1-15 [A-Za-z0-9_]; Instagram: 1-30 [A-Za-z0-9._];
  // LinkedIn: 1-100 [A-Za-z0-9-] (public profile ids may contain hyphens).
  const handleOk = platform === 'linkedin'
    ? /^[A-Za-z0-9-]{1,100}$/.test(screenName)
    : platform === 'instagram' ? /^[A-Za-z0-9._]{1,30}$/.test(screenName) : /^[A-Za-z0-9_]{1,15}$/.test(screenName)
  const idOk = platform === 'linkedin' ? /^[A-Za-z0-9-]{1,100}$/.test(String(id)) : /^\d{1,25}$/.test(String(id))
  if (!handleOk || !idOk) return

  const visible = tweets
    .filter((tweet) => tweet.id && /^\d{10,25}$/.test(tweet.id) && !isRetweet(tweet))
    .sort((a, b) => platform === 'x'
      ? (b.view_count || 0) - (a.view_count || 0)
      : (b.favorite_count || 0) - (a.favorite_count || 0))
    .slice(0, MAX_TWEETS)
  const seen = new Set(tweets.map((tweet) => tweet.id))
  const existing = deletedIds.get(String(id))
  const deleted = existing ? Array.from(existing).filter((tweetId) => !seen.has(tweetId)).slice(0, MAX_DELETED) : []
  const range = syncedRanges.get(String(id))
  if (!visible.length && !deleted.length) return

  const key = `${platform}:${screenName.toLowerCase()}`
  const signature = fingerprint(visible, deleted, range)
  if (lastPublished.get(key) === signature) return
  lastPublished.set(key, signature)
  deletedIds.delete(String(id))
  syncedRanges.delete(String(id))

  const payload: ScanPayload = {
    platform,
    profile: {
      id: String(id),
      screen_name: screenName,
      name: user.name || '',
      description: user.description || '',
      location: user.location || '',
      followers_count: user.followers_count || 0,
      friends_count: user.friends_count || 0,
      statuses_count: user.statuses_count || 0,
      avatar_url: user.profile_image_url_https || '',
      verified: !!(user.verified || user.is_blue_verified),
      protected: false,
    },
    tweets: visible.map((tweet) => ({
      id: tweet.id,
      created_at: tweet.created_at,
      full_text: tweet.full_text || '',
      views: tweet.view_count || 0,
      likes: tweet.favorite_count || 0,
      reposts: tweet.retweet_count || 0,
      replies: tweet.reply_count || 0,
      bookmarks: tweet.bookmark_count || 0,
      quotes: tweet.quote_count || 0,
      is_reply: isReply(tweet),
      is_quote: isQuote(tweet),
      is_guest_top: !!tweet.guest_top,
      lang: tweet.lang || '',
      quick_promote_eligibility: tweet.quick_promote_eligibility?.eligibility || null,
    })),
    ...(deleted.length ? {deleted_ids: deleted} : {}),
    ...(range ? {synced_range: {from_ms: range.fromMs, to_ms: range.toMs, includes_replies: range.includesReplies}} : {}),
  }
  try {
    chrome.runtime.sendMessage({type: 'ms:publish-scan', payload}, () => { void chrome.runtime.lastError })
  } catch { /* ignore */ }
}

// ---- Full timeline sync ----

interface DirectionState {
  pages: number
  cursor?: string
  oldest: number
  ended: boolean
  stalled: boolean
}

interface CoverageState {
  top: DirectionState
  back?: DirectionState
}

function coverageKey(userId: string, coverage?: TimelineCoverage, top?: {oldest: number}, back?: {cursor?: string; oldest: number; ended: boolean; stalled: boolean}): TimelineCoverage {
  return {
    user_id: userId,
    newest: top?.oldest ?? Date.now(),
    oldest: back?.oldest ?? coverage?.oldest ?? Date.now(),
    cursor: back?.cursor ?? coverage?.cursor,
    complete: !!(back?.ended ?? coverage?.complete),
  }
}

function combineCoverage(userId: string, coverage: TimelineCoverage | undefined, top: CoverageState['top'], back: CoverageState['back'] | undefined, now: number, maxReached = false): TimelineCoverage | undefined {
  const fromBack = coverage && back ? {
    user_id: userId,
    newest: coverage.newest,
    oldest: back.oldest,
    cursor: back.cursor,
    complete: back.ended,
  } : undefined
  const fromTop = top.pages ? {
    user_id: userId,
    newest: now,
    oldest: top.oldest,
    cursor: undefined,
    complete: top.ended,
  } : undefined
  if (!fromTop && !fromBack) return undefined
  if (!fromTop) return fromBack
  if (!fromBack) return fromTop
  const topSpan = fromTop.newest - (fromTop.complete ? -Infinity : fromTop.oldest)
  const backSpan = fromBack.newest - (fromBack.complete ? -Infinity : fromBack.oldest)
  const better = fromBack.oldest <= fromTop.newest ? fromTop : fromBack
  const winner = maxReached || topSpan > backSpan ? fromTop : fromBack
  return {
    ...winner,
    newest: now,
    oldest: Math.min(fromTop.oldest, fromBack.oldest),
  }
}

function coverageOldest(coverage?: TimelineCoverage): number {
  return coverage?.complete ? -Infinity : coverage?.oldest ?? Infinity
}

function canContinueTop(state: CoverageState, coverage: TimelineCoverage | undefined, start: number, now: number, refreshFrom?: number): boolean {
  return (!coverage || refreshFrom !== undefined || now - coverage.newest > 300000)
    && !state.top.ended
    && !state.top.stalled
    && (state.top.pages < 2 || (coverage && state.top.oldest > coverage.newest) || (refreshFrom !== undefined && state.top.oldest > refreshFrom))
}

function nextDirection(state: CoverageState, coverage: TimelineCoverage | undefined, start: number, now: number, refreshFrom?: number): 'top' | 'back' | undefined {
  if (canContinueTop(state, coverage, start, now, refreshFrom)) return 'top'
  const current = combineCoverage('', coverage, state.top, state.back, now)
  if (current && coverageOldest(current) <= start) return undefined

  let direction: 'top' | 'back' | undefined
  if (!state.top.pages) direction = state.back ? 'back' : undefined
  else if (!coverage || !state.back) direction = 'top'
  else {
    const topOldest = state.top.ended ? -Infinity : state.top.oldest
    const backOldest = state.back.ended ? -Infinity : state.back.oldest
    direction = topOldest <= coverage.newest && backOldest < topOldest ? 'back' : 'top'
  }
  if (direction === 'back' && state.back && (!state.back.ended && !state.back.stalled)) return 'back'
  if (direction === 'top' && !state.top.ended && !state.top.stalled) return 'top'
  return !state.top.ended && !state.top.stalled ? 'top' : undefined
}

function applyPage(state: CoverageState, direction: 'top' | 'back', page: {tweets: Tweet[]; cursor?: string}, userId: string): Tweet[] {
  const tweets = page.tweets.filter((tweet) => tweet.id && tweet.user_id_str === userId && typeof tweet.created_at === 'number')
  const directionState = state[direction]!
  const pinned = new Set<string>()
  const relevant = oldestRelevant(tweets, Array.from(pinned))
  if (relevant !== undefined) directionState.oldest = Math.min(directionState.oldest, relevant)
  if (!page.cursor) {
    if (!tweets.length || page.cursor === directionState.cursor) directionState.ended = true
    else directionState.stalled = true
  }
  directionState.cursor = page.cursor
  directionState.pages += 1
  return tweets
}

export async function syncTimeline(options: {
  userId: string
  start: number
  now?: number
  refreshFrom?: number
  maxPages?: number
  coverage?: TimelineCoverage
  canFetch: () => boolean
  fetchPage: (cursor?: string) => Promise<{tweets: Tweet[]; cursor?: string; pinnedIds?: string[]}>
  savePage: (tweets: Tweet[], coverage?: TimelineCoverage) => Promise<void>
}): Promise<{partial: boolean; reread?: {from: number; to: number; ids: Set<string>}}> {
  const now = Date.now()
  const state: CoverageState = {
    top: {pages: 0, oldest: options.now ?? now, ended: false, stalled: false},
    back: options.coverage && {
      pages: 0,
      cursor: options.coverage.cursor,
      oldest: options.coverage.oldest,
      ended: !!options.coverage.complete,
      stalled: !options.coverage.cursor,
    },
  }
  const maxPages = options.maxPages ?? 50
  const topIds = new Set<string>()
  let pages = 0
  let failed = false
  let maxReached = false

  for (let direction = nextDirection(state, options.coverage, options.start, now, options.refreshFrom); direction; direction = nextDirection(state, options.coverage, options.start, now, options.refreshFrom)) {
    if (pages >= maxPages) {
      maxReached = true
      break
    }
    if (!options.canFetch()) break
    const cursor = direction === 'top' ? undefined : state.back?.cursor
    pages += 1
    let page: {tweets: Tweet[]; cursor?: string; pinnedIds?: string[]}
    try {
      page = await options.fetchPage(cursor)
    } catch (error) {
      console.warn('[timelineSync] page failed:', error)
      failed = true
      break
    }
    const saved = applyPage(state, direction, page, options.userId)
    if (direction === 'top') saved.forEach((tweet) => topIds.add(tweet.id))
    await options.savePage(saved, combineCoverage(options.userId, options.coverage, state.top, state.back, now, maxReached))
  }

  const result = combineCoverage(options.userId, options.coverage, state.top, state.back, now, maxReached)
  if (maxReached && result) await options.savePage([], result)
  const {refreshFrom, start} = options
  const top = state.top
  return {
    partial: failed || !result || coverageOldest(result) > start || result.newest < now - 300000 || (refreshFrom !== undefined && !top.ended && top.oldest > refreshFrom),
    reread: state.top.pages ? {from: state.top.oldest, to: now, ids: topIds} : undefined,
  }
}

const pendingSyncs = new Map<string, Promise<void>>()
const FULL_PAGES = 10
const QUICK_PAGES = 2
const REFRESH_PAGES = 30
const PAGE_DELAY = 350

export function syncForUser(
  userId: string,
  start: number,
  refreshFrom: number | undefined,
  onProgress?: (update: {tweets: Tweet[]; partial: boolean}) => void,
): Promise<{tweets: Tweet[]; partial: boolean}> {
  const task = (pendingSyncs.get(userId) || Promise.resolve()).then(() => performSync(userId, start, refreshFrom, onProgress))
  pendingSyncs.set(userId, task.then(() => {}, () => {}))
  return task
}

async function performSync(userId: string, start: number, refreshFrom: number | undefined, onProgress?: (update: {tweets: Tweet[]; partial: boolean}) => void): Promise<{tweets: Tweet[]; partial: boolean}> {
  let pages = 0
  let sawReplies = false
  const coverage = await getTimelineCoverage(userId)
  const {partial, reread} = await syncTimeline({
    userId,
    start,
    refreshFrom,
    now: Date.now(),
    maxPages: refreshFrom !== undefined ? REFRESH_PAGES : QUICK_PAGES,
    coverage,
    canFetch: () => pickOperation(pages) !== null,
    fetchPage: async (cursor) => {
      if (pages > 0) await new Promise((resolve) => setTimeout(resolve, PAGE_DELAY))
      const operation = pickOperation(pages) || TIMELINE_OPS[0]
      try {
        const {data, limit} = await fetchTimelinePage(userId, cursor, operation)
        pages += 1
        if (operation.operationName !== 'UserTweetsAndReplies') sawReplies = true
        if (limit) logLimit(operation.operationName, limit)
        return {
          tweets: data.tweets,
          cursor: data.cursor,
          pinnedIds: data.users.find((user) => user.id === userId)?.pinned_tweet_ids_str || [],
        }
      } catch (error: any) {
        if (error?.limit && (error.limit.remain !== undefined || error.limit.reset !== undefined)) logLimit(operation.operationName, error.limit)
        else if (error?.status === 429) logLimit(operation.operationName, {remain: '0', reset: String(Math.floor(Date.now() / 1000) + 300)})
        throw error
      }
    },
    savePage: async (tweets, nextCoverage) => {
      if (nextCoverage) await saveTweetsAndCoverage(tweets, nextCoverage)
      if (onProgress && tweets.length > 0) {
        onProgress({tweets: await getTweetsInRange(userId, start), partial: true})
      }
    },
  })
  // NOTE: The old code deleted every stored tweet in the refreshed "top" range
  // that wasn't returned by the top fetch (deleteUnseenTweetsInRange). The top
  // fetch uses a single timeline operation (usually UserOriginalsTimeline),
  // which omits replies and can rank/filter posts differently — so perfectly
  // valid posts (including high-view ones) were silently deleted. Keeping the
  // snapshots is strictly safer: a stale post is far less harmful than a
  // missing one, and stats are re-fetched/updated on every subsequent visit.
  return {tweets: await getTweetsInRange(userId, start), partial}
}

export async function reconcileGuest(userId: string): Promise<string[]> {
  return reconcileGuestTopTweets(userId, new Set())
}

export {getTweetsInRange, findUser, cleanTweet, cleanUser, trackDeleted, trackRange}
