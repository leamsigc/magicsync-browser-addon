export interface TweetMediaSize {
  w?: number
  h?: number
}

export interface TweetMedia {
  id_str?: string
  media_key?: string
  media_url?: string
  media_url_https?: string
  url?: string
  type?: string
  source_status_id_str?: string
  sizes?: {
    large?: TweetMediaSize
    small?: TweetMediaSize
  }
  video_info?: {
    variants: Array<{url: string; content_type?: string; bitrate?: number}>
  }
}

export interface TweetEntities {
  urls?: Array<{url: string; display_url?: string; expanded_url?: string}>
  media?: TweetMedia[]
  hashtags?: Array<{text: string}>
  user_mentions?: Array<{screen_name: string}>
}

import type {PlatformId} from './platform'

export interface Tweet {
  id: string
  platform?: PlatformId
  id_str?: string
  rest_id?: string
  __typename?: string
  user_id_str?: string
  created_at: number
  full_text: string
  view_count: number
  favorite_count: number
  retweet_count: number
  quote_count: number
  reply_count: number
  bookmark_count: number
  lang?: string
  guest_top?: boolean
  entities?: TweetEntities
  in_reply_to_status_id_str?: string
  in_reply_to_screen_name?: string
  conversation_id_str?: string
  is_quote_status?: boolean
  quoted_status_id_str?: string
  quoted_status_result?: any
  retweeted_status_id_str?: string
  retweeted_status_result?: any
  quick_promote_eligibility?: {eligibility?: string}
  core?: any
  legacy?: any
  author?: User
  [key: string]: any
}

export interface User {
  id: string
  platform?: PlatformId
  uid?: string
  id_str?: string
  rest_id?: string
  screen_name: string
  name: string
  description?: string
  location?: string
  url?: string
  followers_count?: number
  friends_count?: number
  statuses_count?: number
  media_count?: number
  favourites_count?: number
  verified?: boolean
  is_blue_verified?: boolean
  verified_type?: string
  protected?: boolean
  profile_image_url_https?: string
  profile_banner_url?: string
  pinned_tweet_ids_str?: string[]
  following?: boolean
  followed_by?: boolean
  [key: string]: any
}

export interface Baseline {
  medianViews: number
  medianEngagement: number
  medianBookmarks: number
  medianLikeRate: number
  sampleSize: number
}

export interface Outlier {
  score: number
  rawViewsScore: number
  engagementScore: number
  formatted: string
  rawViewsFormatted: string
  bookmarkRate: number
  engagementRate: number
  likeRate: number
  isBoosted: boolean
  boostReason: string | null
  tier: string
}

export interface ScanPayload {
  platform: PlatformId
  profile: {
    id: string
    screen_name: string
    name: string
    description: string
    location: string
    followers_count: number
    friends_count: number
    statuses_count: number
    avatar_url: string
    verified: boolean
    protected: boolean
  }
  tweets: Array<{
    id: string
    created_at: number
    full_text: string
    views: number
    likes: number
    reposts: number
    replies: number
    bookmarks: number
    quotes: number
    is_reply: boolean
    is_quote: boolean
    is_guest_top: boolean
    lang: string
    quick_promote_eligibility: string | null
  }>
  deleted_ids?: string[]
  synced_range?: {from_ms: number; to_ms: number; includes_replies: boolean}
}

export interface TimelineCoverage {
  user_id: string
  newest: number
  oldest: number
  cursor?: string
  complete: boolean
}

export interface StatsSnapshot {
  id: string
  tweet_id: string
  ts: number
  views: number
  likes: number
  reposts: number
  replies: number
  bookmarks: number
}

export interface RateLimit {
  total?: string
  remain?: string
  reset?: string
}

export interface GraphQLMessage {
  caller: '__x_gql__'
  op: string
  queryId?: string
  text: string
  platform?: PlatformId
  userId?: string
  requestUserId?: string
  requestUsername?: string
  requestCursor?: string
  limit?: RateLimit
}

export interface AppProps {
  isHideSidebar: boolean
  isAutoResize: boolean
  hideChatbox: boolean
  isCloseToMainColumn?: boolean
  panelWidth?: number
  baseUrl?: string
  period: number
  visible: boolean
  sort: string
  desc: boolean
  shareCommunityCache: boolean
  theme?: 'system' | 'dark' | 'dim' | 'light'
  user?: User | null
  screen_name?: string
  aiCopyCount?: number
  reviewAskDismissed?: boolean
  tweetListDateFormat?: string
  tweetListDisplayOlderTweetsEnable?: boolean
  periodDefaultAllTimeV2?: boolean
  currentPath?: string
  requestLog?: Record<string, {limit?: RateLimit}>
  [key: string]: any
}
