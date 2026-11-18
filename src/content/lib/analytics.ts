import {formatDate, getPlainText, isQuote, isReply, postTypeTitle, describePosts, formatCount} from './format'
import type {Baseline, Outlier, Tweet} from './types'

/** likes + reposts*2 + replies*1.5 + bookmarks*2 */
export function engagementWeight(tweet: Tweet): number {
  const likes = tweet.favorite_count || 0
  const reposts = (tweet.retweet_count || 0) + (tweet.quote_count || 0)
  const replies = tweet.reply_count || 0
  const bookmarks = tweet.bookmark_count || 0
  return likes + reposts * 2 + replies * 1.5 + bookmarks * 2
}

export function percentile(values: Float64Array, count: number, fraction: number): number {
  if (count === 0) return 0
  const sorted = count === values.length ? values : values.subarray(0, count)
  sorted.sort()
  if (fraction === 0.5) {
    const middle = Math.floor(count / 2)
    return count % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
  }
  const index = Math.min(count - 1, Math.max(0, Math.floor(count * fraction)))
  return sorted[index]
}

const BOOST_ELIGIBILITY = new Set([
  'EligibleWithPreviousCampaign',
  'IneligibleBoostCampaignRunning',
  'IneligibleCampaignRunning',
  'IneligibleCampaignPaused',
  'IneligibleCampaignUnderReview',
])

export function isPromoted(tweet: Tweet): boolean {
  const eligibility = tweet.quick_promote_eligibility?.eligibility
  return typeof eligibility === 'string' && BOOST_ELIGIBILITY.has(eligibility)
}

/** Chooses the posts used to compute a baseline, excluding RTs and replies when a clean sample exists. */
function baselinePool(tweets: Tweet[]): {pool: Tweet[]; guestOnly: boolean} {
  let original = 0
  let nonReply = 0
  let nonGuest = 0
  for (const tweet of tweets) {
    if (tweet.full_text?.startsWith('RT @')) continue
    const guest = !tweet.guest_top
    if (guest) nonGuest += 1
    if (!isReply(tweet)) {
      original += 1
      if (guest) nonReply += 1
    }
  }
  const enoughOriginals = original >= 5
  const count = enoughOriginals ? nonReply : nonGuest
  const enoughNonGuest = count >= 5

  const clean: Tweet[] = []
  let kept = 0
  for (const tweet of tweets) {
    if (tweet.full_text?.startsWith('RT @')) continue
    if (enoughOriginals && isReply(tweet)) continue
    if (enoughNonGuest && tweet.guest_top) continue
    kept += 1
    if (!isPromoted(tweet)) clean.push(tweet)
  }

  const guestOnly = !enoughNonGuest && count < kept
  if (clean.length >= 3) return {pool: clean, guestOnly}
  if (kept === 0) return {pool: tweets, guestOnly: false}
  if (clean.length === kept) return {pool: clean, guestOnly}

  const fallback: Tweet[] = []
  for (const tweet of tweets) {
    if (tweet.full_text?.startsWith('RT @')) continue
    if (enoughOriginals && isReply(tweet)) continue
    if (enoughNonGuest && tweet.guest_top) continue
    fallback.push(tweet)
  }
  return {pool: fallback, guestOnly}
}

export function getBaseline(tweets: Tweet[]): Baseline {
  if (!tweets.length) {
    return {medianViews: 0, medianEngagement: 0, medianBookmarks: 0, medianLikeRate: 0.4, sampleSize: 0}
  }
  const {pool, guestOnly} = baselinePool(tweets)
  const size = pool.length
  const views = new Float64Array(size)
  const engagement = new Float64Array(size)
  const bookmarks = new Float64Array(size)
  const likeRates = new Float64Array(size)
  let viewCount = 0
  let engagementCount = 0
  let likeRateCount = 0

  for (let index = 0; index < size; index += 1) {
    const tweet = pool[index]
    const view = tweet.view_count || 0
    const likes = tweet.favorite_count || 0
    const saved = tweet.bookmark_count || 0
    if (view > 0) views[viewCount++] = view
    const weight = engagementWeight(tweet)
    if (weight > 0) engagement[engagementCount++] = weight
    bookmarks[index] = saved
    if (view >= 500) {
      const rate = (likes / view) * 100
      if (rate > 0) likeRates[likeRateCount++] = rate
    }
  }

  const fraction = guestOnly && size >= 15 ? 0.05 : 0.5
  return {
    medianViews: percentile(views, viewCount, fraction),
    medianEngagement: percentile(engagement, engagementCount, fraction),
    medianBookmarks: percentile(bookmarks, size, fraction),
    medianLikeRate: likeRateCount === 0 ? 0.4 : percentile(likeRates, likeRateCount, 0.5),
    sampleSize: size,
  }
}

/** 4.2x -> "4.2×", 158 -> "158×", <= 0 -> "-" */
export function formatMultiplier(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '-'
  if (value >= 100) return `${Math.round(value)}×`
  const tenths = value * 10
  const rounded = Math.round(tenths)
  if (tenths === rounded - 0.5) {
    const text = value.toFixed(1)
    return value >= 10 && text.endsWith('.0') ? `${text.slice(0, -2)}×` : `${text}×`
  }
  const whole = Math.trunc(rounded / 10)
  const fraction = rounded % 10
  return value >= 10 && fraction === 0 ? `${whole}×` : `${whole}.${fraction}×`
}

export function tierOf(value: number, boosted = false): string {
  if (boosted) return 'boosted'
  if (value >= 5) return 'mega'
  if (value >= 2) return 'high'
  if (value >= 1.2) return 'above'
  if (value >= 0.7) return 'normal'
  return 'low'
}

export function tierClass(tier: string): string {
  switch (tier) {
    case 'mega':
    case 'high': return 'text-zinc-900 dark:text-[#e7e9ea] font-medium'
    case 'above': return 'text-zinc-700 dark:text-[#e7e9ea]/85'
    case 'normal':
    case 'low': return 'text-[#536471] dark:text-[#71767b]'
    case 'boosted': return 'text-[#7856ff]'
    default: return ''
  }
}

/** Computes the organic-outlier multiplier and boosted/paid detection for one post. */
export function getOutlier(tweet: Tweet, baseline: Baseline): Outlier {
  const views = tweet.view_count || 0
  const likes = tweet.favorite_count || 0
  const reposts = (tweet.retweet_count || 0) + (tweet.quote_count || 0)
  const replies = tweet.reply_count || 0
  const bookmarks = tweet.bookmark_count || 0
  const weight = engagementWeight(tweet)

  const viewsScore = baseline.medianViews > 0 && views > 0 ? views / baseline.medianViews : 0
  const engagementScore = baseline.medianEngagement > 0 ? weight / baseline.medianEngagement : 0
  const bookmarkRate = views > 0 ? (bookmarks / views) * 100 : 0
  const likeRate = views > 0 ? (likes / views) * 100 : 0
  const engagementRate = views > 0 ? ((likes + reposts + replies + bookmarks) / views) * 100 : 0

  let reason: string | null = null
  if (isPromoted(tweet)) {
    reason = 'x_campaign'
  } else if (views >= 15000 && viewsScore >= 4) {
    const ratio = viewsScore / Math.max(0.5, engagementScore)
    const threshold = Math.min(0.085, Math.max(0.035, baseline.medianLikeRate * 0.25))
    if (ratio >= 5 && likeRate < threshold && engagementRate < 0.16) reason = 'paid_reach_skew'
  }

  const boosted = reason !== null
  const score = boosted ? (engagementScore || viewsScore) : viewsScore > 0 ? viewsScore : engagementScore

  return {
    score,
    rawViewsScore: viewsScore,
    engagementScore,
    formatted: formatMultiplier(score),
    rawViewsFormatted: formatMultiplier(viewsScore),
    bookmarkRate,
    engagementRate,
    likeRate,
    isBoosted: boosted,
    boostReason: reason,
    tier: tierOf(score, boosted),
  }
}

export function sortedPosts(tweets: Tweet[], sortKey: string, desc: boolean, outliers: Record<string, Outlier>): Tweet[] {
  const first = tweets[0]
  const comparator = (a: Tweet, b: Tweet): number => {
    if (sortKey === 'outlier_score') {
      const left = outliers[a.id]
      const right = outliers[b.id]
      if (desc && !!left?.isBoosted !== !!right?.isBoosted) return left?.isBoosted ? 1 : -1
      const difference = (right?.score || 0) - (left?.score || 0)
      return desc ? difference : -difference
    }
    const left = (first as any)?.[sortKey]
    switch (typeof left) {
      case 'string':
        return desc
          ? String(b[sortKey]).localeCompare(String(a[sortKey]))
          : String(a[sortKey]).localeCompare(String(b[sortKey]))
      case 'boolean':
        return desc
          ? (b[sortKey] ? 1 : 0) - (a[sortKey] ? 1 : 0)
          : (a[sortKey] ? 1 : 0) - (b[sortKey] ? 1 : 0)
      default:
        if (sortKey === 'retweet_count') {
          const l = (a.retweet_count || 0) + (a.quote_count || 0)
          const r = (b.retweet_count || 0) + (b.quote_count || 0)
          return desc ? r - l : l - r
        }
        const l = Number(a[sortKey]) || 0
        const r = Number(b[sortKey]) || 0
        return desc ? r - l : l - r
    }
  }
  return [...tweets].sort(comparator)
}

export function summarizePost(tweet: Tweet, baseline: Baseline, user?: any, sampleSize?: number): string {
  const metrics = getOutlier(tweet, baseline)
  const author = user?.screen_name ? `@${user.screen_name}` : 'unknown'
  const date = formatDate(tweet.created_at, 'YYYY-MM-DD')
  const views = tweet.view_count || 0
  const likes = tweet.favorite_count || 0
  const reposts = (tweet.retweet_count || 0) + (tweet.quote_count || 0)
  const replies = tweet.reply_count || 0
  const bookmarks = tweet.bookmark_count || 0
  const url = user?.screen_name
    ? `https://x.com/${user.screen_name}/status/${tweet.id}`
    : `https://x.com/i/status/${tweet.id}`
  const label = metrics.score > 0 && sampleSize !== undefined && sampleSize > 1
    ? metrics.isBoosted
      ? `⚡ BOOSTED (${metrics.formatted} organic eng · ${metrics.rawViewsFormatted} paid views)`
      : `${metrics.formatted} outlier`
    : null
  return [
    `${author} (${date})`,
    postTypeTitle(tweet),
    label,
    `${formatCount(views, {useDecimal: true})} views`,
    `${formatCount(likes, {useDecimal: true})} likes`,
    `${formatCount(reposts, {useDecimal: true})} RTs`,
    `${formatCount(replies, {useDecimal: true})} replies`,
    `${formatCount(bookmarks, {useDecimal: true})} bookmarks`,
    views > 0 ? `${metrics.bookmarkRate.toFixed(2)}% save rate` : null,
  ].filter(Boolean).join(' · ') + `\nURL: ${url}\n\n${getPlainText(tweet)}`
}

export {describePosts}
