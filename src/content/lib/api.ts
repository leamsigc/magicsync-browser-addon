import {cleanTweet, cleanUser, insertUsers, uniqueById} from './db'
import {withTransactionId} from './signer'
import type {RateLimit, Tweet, User} from './types'

const BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA'

const BASE_HEADERS: Record<string, string> = {
  authorization: BEARER,
  'x-twitter-client-language': 'en',
  'x-twitter-active-user': 'yes',
  'accept-language': 'en',
}

function operation(name: string, id: string) {
  return {operationName: name, queryId: id, path: `/i/api/graphql/${id}/${name}`}
}

const FEATURES: Record<string, boolean> = {
  rweb_video_screen_enabled: false,
  rweb_cashtags_enabled: true,
  profile_label_improvements_pcf_label_in_post_enabled: true,
  responsive_web_profile_redirect_enabled: true,
  rweb_tipjar_consumption_enabled: false,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  premium_content_api_read_enabled: false,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  responsive_web_grok_analyze_button_fetch_trends_enabled: false,
  responsive_web_grok_analyze_post_followups_enabled: true,
  rweb_cashtags_composer_attachment_enabled: true,
  responsive_web_jetfuel_frame: true,
  rweb_sports_post_context_enabled: true,
  responsive_web_grok_share_attachment_enabled: true,
  responsive_web_grok_annotations_enabled: true,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  responsive_web_conversational_replies_downvote_enabled: false,
  graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true,
  longform_notetweets_consumption_enabled: true,
  responsive_web_twitter_article_tweet_consumption_enabled: true,
  content_disclosure_indicator_enabled: true,
  content_disclosure_ai_generated_indicator_enabled: true,
  responsive_web_grok_show_grok_translated_post: true,
  responsive_web_grok_analysis_button_from_backend: true,
  post_ctas_fetch_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: false,
  responsive_web_nested_quote_preview_enabled: true,
  responsive_web_grok_image_annotation_enabled: true,
  responsive_web_grok_imagine_annotation_enabled: true,
  responsive_web_grok_community_note_auto_translation_is_enabled: true,
  responsive_web_enhance_cards_enabled: false,
}

const FIELD_TOGGLES = {withArticlePlainText: false, withPayments: true}

export const SEARCH_OP = {...operation('SearchTimeline', 'irezafrnzav4Ulf1vDkEBg'), features: FEATURES}
export const ORIGINALS_OP = {...operation('UserOriginalsTimeline', 'QLGv_wL7wziqsHhU0K100w'), features: FEATURES, fieldToggles: FIELD_TOGGLES}
export const USER_TWEETS_OP = {...operation('UserTweets', '7_KBXBpG0zBPRN6UCIV0-w'), features: FEATURES, fieldToggles: FIELD_TOGGLES}
export const REPLIES_OP = {...operation('UserTweetsAndReplies', 'bnsYxFljT6y98rFwiGr3fw'), features: FEATURES, fieldToggles: FIELD_TOGGLES}
// UserTweetsAndReplies is the primary operation: X's "originals" timeline
// silently omits some posts (replies, quotes, and other ranked items), so using
// it first made those posts disappear. The fuller operation also lets passive
// capture and the active scan converge on the same set.
export const TIMELINE_OPS = [REPLIES_OP, USER_TWEETS_OP, ORIGINALS_OP]

export const THREAD_OP = {
  ...operation('TweetDetail', '3BlMtudy4N-d78ch7zTLZQ'),
  features: FEATURES,
  fieldToggles: {
    withArticleRichContentState: true,
    withArticlePlainText: false,
    withArticleSummaryText: true,
    withArticleVoiceOver: true,
    withGrokAnalyze: false,
    withDisallowedReplyControls: false,
    withPayments: false,
    withDmBlocks: false,
  },
}

export const PROFILE_OP = {
  ...operation('UserByScreenName', 'AMIBMjtxEEATh4z8V9GtRg'),
  features: {
    hidden_profile_subscriptions_enabled: true,
    profile_label_improvements_pcf_label_in_post_enabled: true,
    responsive_web_profile_redirect_enabled: true,
    rweb_tipjar_consumption_enabled: false,
    verified_phone_label_enabled: false,
    subscriptions_verification_info_is_identity_verified_enabled: true,
    subscriptions_verification_info_verified_since_enabled: true,
    highlights_tweets_tab_ui_enabled: true,
    responsive_web_twitter_article_notes_tab_enabled: true,
    subscriptions_feature_can_gift_premium: false,
    creator_subscriptions_tweet_preview_api_enabled: true,
    responsive_web_graphql_timeline_navigation_enabled: true,
  },
  fieldToggles: {withAuxiliaryUserLabels: true, withPayments: false},
}

export const USERS_OP = {
  ...operation('UsersByRestIds', 'ubfbnAM4qTlMTOYleYhXSg'),
  features: {
    profile_label_improvements_pcf_label_in_post_enabled: true,
    responsive_web_profile_redirect_enabled: true,
    rweb_tipjar_consumption_enabled: false,
    verified_phone_label_enabled: false,
    responsive_web_graphql_timeline_navigation_enabled: true,
  },
}

export function updateQueryIds(op: string, queryId?: string): void {
  if (!queryId || !/^[A-Za-z0-9_-]{16,32}$/.test(queryId)) return
  for (const candidate of TIMELINE_OPS) {
    if (candidate.operationName === op && candidate.queryId !== queryId) {
      candidate.queryId = queryId
      candidate.path = `/i/api/graphql/${queryId}/${op}`
    }
  }
  if (op === 'UserByScreenName' && PROFILE_OP.queryId !== queryId) {
    PROFILE_OP.queryId = queryId
    PROFILE_OP.path = `/i/api/graphql/${queryId}/UserByScreenName`
  }
}

function readCookies(): Record<string, any> {
  let raw = ''
  try {
    raw = typeof document !== 'undefined' ? document.cookie || '' : ''
  } catch {
    return {}
  }
  if (!raw) return {}
  return raw.split(';').reduce<Record<string, any>>((result, entry) => {
    const [rawKey, ...rest] = entry.trim().split('=')
    if (!rawKey) return result
    let key = rawKey
    let value = rest.join('=')
    try {
      key = decodeURIComponent(rawKey)
      value = decodeURIComponent(value)
    } catch { /* ignore */ }
    try {
      result[key] = JSON.parse(value)
    } catch {
      result[key] = value
    }
    return result
  }, {})
}

function appendQuery(url: string, params?: Record<string, any>): string {
  if (!params) return url
  const parts = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null)
    .map((key) => `${key}=${typeof params[key] === 'object' ? encodeURIComponent(JSON.stringify(params[key])) : params[key]}`)
  return parts.length ? `${url}?${parts.join('&')}` : url
}

export function rateLimitFromHeaders(headers: Headers): RateLimit | undefined {
  const limit = headers.get('x-rate-limit-limit') || undefined
  const remain = headers.get('x-rate-limit-remaining') || undefined
  const reset = headers.get('x-rate-limit-reset') || undefined
  if (!limit && !remain && !reset) return undefined
  return {total: limit, remain, reset}
}

export interface RequestResult<T = any> {
  data: T
  errors?: any[]
  limit?: RateLimit
}

/** Authenticated GraphQL GET with CSRF token + generated transaction id. */
export async function graphqlRequest<T = any>(path: string, options: {queries: Record<string, any>; transform?: (data: any) => T}): Promise<RequestResult<T>> {
  const url = appendQuery(path, options.queries)
  const cookies = readCookies()
  let headers: Record<string, string> = {
    ...BASE_HEADERS,
    'x-csrf-token': cookies.ct0 || '',
    'X-Twitter-Auth-Type': 'OAuth2Session',
  }
  headers = await withTransactionId(headers, 'get', url)
  const response = await fetch(url, {headers, method: 'get'})
  const limit = rateLimitFromHeaders(response.headers)
  if (!response.ok) {
    throw Object.assign(new Error(`X API request failed: ${response.status}`), {limit, status: response.status})
  }
  const payload = await response.json()
  normalizeUser(payload)
  if (payload?.errors?.length && !payload?.data) {
    return {data: undefined as T, errors: payload.errors, limit}
  }
  return {data: options.transform ? options.transform(payload) : payload, errors: payload?.errors, limit}
}

/** Recursively fills `legacy` fields for new-style `User` objects. */
export function normalizeUser(value: any, depth = 0): void {
  if (depth > 14 || !value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) normalizeUser(item, depth + 1)
    return
  }
  if (value.__typename === 'User' && value.core && !value.legacy) {
    value.legacy = Object.fromEntries(Object.entries({
      screen_name: value.core.screen_name,
      name: value.core.name,
      description: value.profile_bio?.description,
      entities: value.profile_bio?.entities,
      location: value.location?.location,
      url: value.website?.url,
      profile_image_url_https: value.avatar?.image_url,
      profile_banner_url: value.banner?.image_url,
      followers_count: value.relationship_counts?.followers,
      friends_count: value.relationship_counts?.following,
      statuses_count: value.tweet_counts?.tweets,
      media_count: value.tweet_counts?.media_tweets,
      favourites_count: value.action_counts?.favorites_count,
      verified: value.verification?.verified,
      verified_type: value.verification?.verified_type,
      following: value.relationship_perspectives?.following,
      followed_by: value.relationship_perspectives?.followed_by,
      protected: value.privacy?.protected,
      pinned_tweet_ids_str: value.pinned_items?.tweet_ids_str,
    }).filter(([, item]) => item !== undefined))
  }
  Object.values(value).forEach((item) => normalizeUser(item, depth + 1))
}

/** Unwraps `TweetWithVisibilityResults` recursively. */
export function unwrapVisibility(value: any, depth = 0): void {
  if (depth > 14 || !value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) unwrapVisibility(item, depth + 1)
    return
  }
  if (value.tweet_results?.result?.__typename === 'TweetWithVisibilityResults' && value.tweet_results.result.tweet) {
    value.tweet_results.result = value.tweet_results.result.tweet
  }
  if (value.retweeted_status_result?.result?.__typename === 'TweetWithVisibilityResults' && value.retweeted_status_result.result.tweet) {
    value.retweeted_status_result.result = value.retweeted_status_result.result.tweet
  }
  for (const key of Object.keys(value)) {
    const item = (value as any)[key]
    if (item && typeof item === 'object') unwrapVisibility(item, depth + 1)
  }
}

function walkEntries(data: any, callback: (entry: any, kind: string) => void): void {
  const instructions = data
  if (!Array.isArray(instructions)) return
  for (const instruction of instructions) {
    if (!instruction || typeof instruction !== 'object') continue
    if (instruction.entry && typeof instruction.entry === 'object') callback(instruction.entry, 'entry')
    if (Array.isArray(instruction.entries)) {
      for (const entry of instruction.entries) callback(entry, 'entries')
    }
  }
}

export interface TimelinePage {
  tweets: Tweet[]
  users: User[]
  cursor?: string
}

function pushTweet(content: any, index: number, buckets: any[][], users: any[][]): void {
  // `content` is either an entry's `content` (itemContent.tweet_results.result)
  // or a module item's `itemContent` (tweet_results.result directly).
  let result = content?.itemContent?.tweet_results?.result ?? content?.tweet_results?.result
  if (result?.__typename === 'TweetWithVisibilityResults' && result.tweet) result = result.tweet
  if (result == null) return
  buckets[index].push(result)
  const author = result.core?.user_results?.result
  if (author != null) users[index].push(author)
  const retweet = result.legacy?.retweeted_status_result?.result
  const unwrapped = retweet?.__typename === 'TweetWithVisibilityResults' && retweet.tweet ? retweet.tweet : retweet
  if (unwrapped == null) return
  buckets[index + 1].push(unwrapped)
  const retweetAuthor = unwrapped.core?.user_results?.result
  if (retweetAuthor != null) users[index + 1].push(retweetAuthor)
}

function pushModule(entry: any, index: number, buckets: any[][], users: any[][]): void {
  const content = entry?.content
  if (!content || typeof content !== 'object') return
  pushTweet(content, index, buckets, users)
  const items = content.items
  if (Array.isArray(items)) {
    for (let i = 0; i < items.length; i += 1) pushTweet(items[i]?.item?.itemContent, index + 2, buckets, users)
  }
}

function flattenGroups(groups: any[][]): any[] {
  const seen = new Set<string>()
  const result: any[] = []
  for (const group of groups) {
    for (const item of group) {
      const id = item?.rest_id || item?.id
      if (!id || seen.has(id)) continue
      seen.add(id)
      result.push(item)
    }
  }
  return result
}

/** Parses a user-timeline GraphQL response into tweets + users + cursor. */
export function parseProfileTimeline(payload: any): TimelinePage {
  const result = payload.data?.user?.result
  const instructions = result?.timeline?.timeline?.instructions ?? result?.timeline_v2?.timeline?.instructions
  const buckets: any[][] = Array.from({length: 8}, () => [])
  const users: any[][] = Array.from({length: 8}, () => [])
  let cursor: string | undefined
  let foundBottom = false
  let foundEntries = false
  let lastValue: string | undefined

  walkEntries(instructions, (entry, kind) => {
    pushModule(entry, kind === 'entry' ? 0 : 4, buckets, users)
    if (kind === 'entries') {
      foundEntries = true
      const value = entry?.content?.value
      lastValue = value
      if (!foundBottom && (entry?.content?.cursorType === 'Bottom' || (typeof entry?.entryId === 'string' && entry.entryId.startsWith('cursor-bottom')))) {
        foundBottom = true
        cursor = value
      }
    }
  })
  if (!foundBottom) cursor = foundEntries ? lastValue : undefined

  const cleanedUsers = flattenGroups(users).map(cleanUser).filter(Boolean) as User[]
  insertUsers(cleanedUsers as any[])
  return {
    tweets: flattenGroups(buckets).map((tweet) => cleanTweet(tweet)).filter((tweet) => !!tweet?.id) as Tweet[],
    users: cleanedUsers,
    cursor,
  }
}

export function parseSearch(payload: any): TimelinePage {
  const instructions = payload.data?.search_by_raw_query?.search_timeline?.timeline?.instructions
  const direct: any[] = []
  const modules: any[] = []
  const entries: any[] = []
  const moduleEntries: any[] = []
  walkEntries(instructions, (entry, kind) => {
    const content = entry?.content
    if (kind === 'entry') {
      if (content && 'value' in content) entries.push(content.value)
      return
    }
    if (content && 'value' in content) moduleEntries.push(content.value)
    const result = content?.itemContent?.tweet_results?.result
    if (result != null) direct.push(result)
    const items = content?.items
    if (Array.isArray(items)) {
      for (const item of items) {
        const nested = item?.item?.itemContent?.tweet_results?.result
        if (nested != null) modules.push(nested)
      }
    }
  })
  const raw = direct.concat(modules).map((tweet) => tweet.tweet || tweet)
  let authors: any[] = []
  if (raw.length) authors = raw.map((tweet) => tweet.core.user_results.result)
  else walkEntries(instructions, (entry, kind) => {
    if (kind !== 'entries') return
    const user = entry?.content?.itemContent?.user_results?.result
    if (user != null) authors.push(user)
  })
  const cursorList = entries.concat(moduleEntries)
  const cleanedUsers = authors.map(cleanUser).filter(Boolean) as User[]
  insertUsers(cleanedUsers as any[])
  return {tweets: raw.map((tweet) => cleanTweet(tweet)).filter(Boolean) as Tweet[], users: cleanedUsers, cursor: cursorList.length ? cursorList[cursorList.length - 1] : undefined}
}

function conversationBucket(instructions: any) {
  const direct: any[] = []
  const directUsers: any[] = []
  const modules: any[] = []
  const moduleUsers: any[] = []
  let last: any
  walkEntries(instructions, (entry, kind) => {
    if (kind !== 'entries') return
    last = entry
    const content = entry?.content
    const result = content?.itemContent?.tweet_results?.result
    if (result != null) {
      direct.push(result)
      const author = result.core?.user_results?.result
      if (author != null) directUsers.push(author)
    }
    const items = content?.items
    if (Array.isArray(items)) {
      for (const item of items) {
        const nested = item?.item?.itemContent?.tweet_results?.result
        if (nested == null) continue
        modules.push(nested)
        const author = nested.core?.user_results?.result
        if (author != null) moduleUsers.push(author)
      }
    }
  })
  return {direct, directUsers, modules, moduleUsers, last}
}

export function parseConversation(payload: any): TimelinePage {
  const data = payload.data
  const first = conversationBucket(data?.threaded_conversation_with_injections_v2?.instructions)
  const second = conversationBucket(data?.threaded_conversation_with_injections?.instructions)
  const tweets = second.modules.concat(second.direct, first.modules, first.direct).filter(Boolean)
  const users = second.moduleUsers.concat(second.directUsers, first.moduleUsers, first.directUsers).filter(Boolean)
  const cursor = second.last ? second.last.content.value : undefined
  const cleanedUsers = users.map(cleanUser).filter(Boolean) as User[]
  insertUsers(cleanedUsers as any[])
  return {tweets: tweets.map((tweet) => cleanTweet(tweet)).filter(Boolean) as Tweet[], users: cleanedUsers, cursor}
}

function parseProfile(payload: any) {
  const result = payload.data?.user?.result
  const users = result ? [result] : []
  insertUsers(users)
  return {user: users.shift()}
}

export async function fetchProfileByScreenName(screenName: string): Promise<{user?: User}> {
  const response = await graphqlRequest(PROFILE_OP.path, {
    queries: {
      variables: {screen_name: screenName, withGrokTranslatedBio: false},
      features: PROFILE_OP.features,
      fieldToggles: PROFILE_OP.fieldToggles,
    },
    transform: parseProfile,
  })
  return {user: response.data.user ? cleanUser(response.data.user) : undefined}
}

export async function fetchTimelinePage(userId: string, cursor: string | undefined, operation = ORIGINALS_OP): Promise<RequestResult<TimelinePage>> {
  return graphqlRequest<TimelinePage>(operation.path, {
    queries: {
      variables: {
        userId,
        cursor,
        count: 20,
        includePromotedContent: true,
        withQuickPromoteEligibilityTweetFields: true,
        withVoice: true,
      },
      features: operation.features,
      fieldToggles: (operation as any).fieldToggles,
    },
    transform: parseProfileTimeline,
  })
}

export async function fetchThread(tweetId: string): Promise<{users: User[]; tweets: Tweet[]}> {
  const variables = {
    referrer: 'me',
    with_rux_injections: false,
    rankingMode: 'Relevance',
    includePromotedContent: true,
    withCommunity: true,
    withQuickPromoteEligibilityTweetFields: true,
    withBirdwatchNotes: true,
    withVoice: true,
    focalTweetId: tweetId,
  }
  const response = await graphqlRequest(THREAD_OP.path, {
    queries: {variables, features: THREAD_OP.features, fieldToggles: THREAD_OP.fieldToggles},
    transform: parseConversation,
  })
  const data = response.data
  insertUsers(data.users as any[])
  return {
    users: data.users.map((user) => cleanUser(user)).filter(Boolean) as User[],
    tweets: data.tweets.map((tweet) => cleanTweet(tweet)).filter(Boolean) as Tweet[],
  }
}

export async function fetchUsersByIds(userIds: string[]): Promise<{users: User[]}> {
  const response = await graphqlRequest(USERS_OP.path, {
    queries: {variables: {userIds}, features: USERS_OP.features},
    transform: (payload: any) => {
      const entries = Array.isArray(payload.data?.users) ? payload.data.users : []
      const users = entries.map((entry: any) => entry?.result).filter(Boolean).map(cleanUser).filter(Boolean)
      insertUsers(users as any[])
      return {users: users as User[]}
    },
  })
  if (response.errors) throw response.errors.map((error: any) => error.message).join()
  return response.data
}

export async function searchTweets(options: Record<string, any>): Promise<{tweets: Tweet[]; users: User[]; cursor?: string}> {
  const {
    from, to, fromDate, toDate, variables, minFaves, query, cursor, type, users,
    links = true, replies = true,
  } = options
  const rawQuery = [
    query,
    from && `from:${from}`,
    to && `to:${to}`,
    minFaves && `min_faves:${minFaves}`,
    fromDate && `since:${formatYmd(fromDate)}`,
    toDate && `until:${formatYmd(toDate)}`,
    users?.length && `(${users.map((user: string) => `from:${user}`).join(' OR ')})`,
    !links && '-filter:links',
    !replies && '-filter:replies',
  ].filter(Boolean).join(' ')
  const products: Record<string, string> = {user: 'People', tweet: 'Top', top: 'Top', new: 'Latest', latest: 'Latest', media: 'Media', list: 'Lists'}
  const response = await graphqlRequest(SEARCH_OP.path, {
    queries: {
      variables: {
        rawQuery,
        cursor,
        count: 20,
        querySource: 'typed_query',
        withGrokTranslatedBio: false,
        withQuickPromoteEligibilityTweetFields: false,
        ...variables,
        product: type ? products[type] : 'Top',
      },
      features: SEARCH_OP.features,
    },
    transform: parseSearch,
  })
  if (response.errors?.length || !response.data) throw new Error(response.errors?.[0]?.message || 'Search failed')
  const data = response.data
  insertUsers(data.users as any[])
  const usersList = data.users.filter((user, index, all) => all.findIndex((item) => item.id === user.id) === index)
  return {
    tweets: data.tweets.map((tweet) => ({...tweet, author: usersList.find((user) => user.id === tweet.user_id_str)})),
    users: usersList,
    cursor: data.cursor,
  }
}

function formatYmd(value: number | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// ---- Guest (logged-out) access ----

const GUEST_TOKEN_KEY = '__MS_GUEST_TOKEN__'
const GUEST_TTL = 7200 * 1000
const GUEST_FEATURES: Record<string, boolean> = {
  rweb_tipjar_consumption_enabled: true,
  responsive_web_graphql_exclude_directive_enabled: true,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true,
  longform_notetweets_consumption_enabled: true,
  responsive_web_twitter_article_tweet_consumption_enabled: true,
  tweet_awards_web_tipping_enabled: false,
  creator_subscriptions_quote_tweet_preview_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  rweb_video_timestamps_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: true,
  responsive_web_enhance_cards_enabled: false,
}

let guestTokenCache: {token: string; expiresAt: number} | null = null
let guestTokenPending: Promise<string | null> | undefined
const guestTimelinePending = new Map<string, Promise<Tweet[]>>()

function readGuestToken(): {token: string; expiresAt: number} | null {
  if (guestTokenCache && guestTokenCache.expiresAt > Date.now()) return guestTokenCache
  try {
    const raw = localStorage.getItem(GUEST_TOKEN_KEY)
    if (raw) {
      const state = JSON.parse(raw)
      if (typeof state?.token === 'string' && /^\d{10,25}$/.test(state.token) && typeof state.expiresAt === 'number' && state.expiresAt > Date.now()) {
        guestTokenCache = {token: state.token, expiresAt: state.expiresAt}
        return guestTokenCache
      }
    }
  } catch { /* ignore */ }
  try {
    const match = document.cookie.match(/(?:^|;\s*)gt=(\d{10,25})/)
    if (match?.[1]) return saveGuestToken(match[1])
  } catch { /* ignore */ }
  return null
}

function saveGuestToken(token: string): {token: string; expiresAt: number} {
  const state = {token, expiresAt: Date.now() + GUEST_TTL}
  guestTokenCache = state
  try {
    localStorage.setItem(GUEST_TOKEN_KEY, JSON.stringify(state))
  } catch { /* ignore */ }
  return state
}

function clearGuestToken(): void {
  guestTokenCache = null
  try {
    localStorage.removeItem(GUEST_TOKEN_KEY)
  } catch { /* ignore */ }
}

async function guestToken(force = false): Promise<string | null> {
  if (force) clearGuestToken()
  else {
    const cached = readGuestToken()
    if (cached) return cached.token
  }
  if (!guestTokenPending) {
    guestTokenPending = (async () => {
      try {
        const response = await fetch('https://api.x.com/1.1/guest/activate.json', {
          method: 'POST',
          credentials: 'omit',
          headers: {authorization: BEARER},
          signal: AbortSignal.timeout(4000),
        })
        if (!response.ok) return null
        const payload = await response.json()
        if (typeof payload?.guest_token === 'string' && /^\d{10,25}$/.test(payload.guest_token)) {
          return saveGuestToken(payload.guest_token).token
        }
        return null
      } catch {
        return null
      } finally {
        guestTokenPending = undefined
      }
    })()
  }
  return guestTokenPending
}

async function guestFetch(url: string): Promise<any | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await guestToken(attempt > 0)
    if (!token) return null
    try {
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          authorization: BEARER,
          'x-guest-token': token,
          'x-twitter-active-user': 'yes',
          'x-twitter-client-language': 'en',
        },
        signal: AbortSignal.timeout(6000),
      })
      const remaining = response.headers.get('x-rate-limit-remaining')
      if (remaining !== null && Number(remaining) <= 1) clearGuestToken()
      if (response.status === 429 || response.status === 403) {
        clearGuestToken()
        continue
      }
      if (!response.ok) return null
      const payload = await response.json()
      normalizeUser(payload)
      return payload
    } catch {
      return null
    }
  }
  return null
}

export async function guestProfile(screenName: string): Promise<User | null> {
  const name = screenName.replace(/^@/, '').trim()
  if (!/^[A-Za-z0-9_]{1,15}$/.test(name)) return null
  const query = JSON.stringify({screen_name: name, withSafetyModeUserFields: true})
  const features = JSON.stringify(PROFILE_OP.features)
  const toggles = JSON.stringify(PROFILE_OP.fieldToggles)
  const url = `${PROFILE_OP.path}?variables=${encodeURIComponent(query)}&features=${encodeURIComponent(features)}&fieldToggles=${encodeURIComponent(toggles)}`
  const payload = await guestFetch(url)
  const result = payload?.data?.user?.result
  if (!result || (!result.rest_id && !result.id)) return null
  const user = cleanUser(result)
  if (!user?.id) return null
  await insertUsers([{...user, uid: user.id}]).catch(() => {})
  return {...user, uid: user.id}
}

export async function guestTopTweets(userId: string, force = false): Promise<Tweet[]> {
  if (!/^\d{1,25}$/.test(userId)) return []
  if (!force) {
    const pending = guestTimelinePending.get(userId)
    if (pending) return pending
  } else guestTimelinePending.delete(userId)

  const task = (async () => {
    try {
      const variables = JSON.stringify({
        userId,
        count: 20,
        includePromotedContent: true,
        withQuickPromoteEligibilityTweetFields: true,
        withVoice: true,
        withV2Timeline: true,
      })
      const features = JSON.stringify(GUEST_FEATURES)
      const url = `${USER_TWEETS_OP.path}?variables=${encodeURIComponent(variables)}&features=${encodeURIComponent(features)}`
      const payload = await guestFetch(url)
      if (!payload?.data) return []
      const page = parseProfileTimeline(payload)
      const tweets = page.tweets.filter((tweet) => tweet.id && tweet.user_id_str === userId && typeof tweet.created_at === 'number' && !tweet.full_text?.startsWith('RT @'))
      if (tweets.length) {
        await insertUsers(page.users as any[])
      }
      if (!tweets.length) return []
      const existing = await import('./db').then((db) => db.getTweetsInRange(userId, 0, Infinity))
      const known = new Set(existing.filter((tweet) => !tweet.guest_top).map((tweet) => tweet.id))
      const marked = tweets.map((tweet) => known.has(tweet.id) ? tweet : {...tweet, guest_top: true})
      await import('./db').then((db) => db.bulkPutTweets(marked))
      return marked
    } catch {
      guestTimelinePending.delete(userId)
      return []
    }
  })()
  guestTimelinePending.set(userId, task)
  return task
}

export async function fetchUsersForCurrentUser(userId: string): Promise<User | null> {
  const result = await fetchUsersByIds([userId]).catch(() => ({users: [] as User[]}))
  return result.users.find((user) => user.id === userId) || null
}

export {uniqueById}
