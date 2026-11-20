import {formatDate, formatCount, getPlainText, postType, postTypeTitle, describePosts, postUrl} from './format'
import {engagementWeight, getBaseline, getOutlier, summarizePost} from './analytics'
import type {Baseline, Tweet, User} from './types'
import {detectPlatform} from './platform'
import {getBaseUrl} from './store'
import {DEFAULT_BASE_URL} from '../../lib/base-url'

/** Configurable base URL (defaults to https://magicsync.dev). */
export function siteUrl(): string {
  return getBaseUrl()
}
export const SITE_URL = DEFAULT_BASE_URL

/** Platform-scoped profile URL, e.g. https://magicsync.dev/instagram/elhistoriadordorado */
export function siteProfileUrl(handle: string): string {
  return `${siteUrl()}/${detectPlatform().id}/${encodeURIComponent(handle)}`
}
export const REVIEW_URL = 'https://chromewebstore.google.com/detail/magicsyncdotdev'
export const COPIED_EVENT = 'ms-copied'

export function shareTagline(): string {
  return `\n\nFound with MagicSync\n${siteUrl()}`
}

export function notifyCopied(): void {
  window.dispatchEvent(new CustomEvent(COPIED_EVENT))
}

export function shareOnX(text: string): void {
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
}

export function reviewPrompt(): string {
  return [
    'MagicSync ranked a profile\'s posts by organic outlier score and I copied the top ones into AI in one click.',
    '',
    siteUrl(),
  ].join('\n')
}

export function markdownForPost(tweet: Tweet, baseline: Baseline, user?: User): string {
  return summarizePost(tweet, baseline, user, baseline.sampleSize)
}

export function markdownForPosts(tweets: Tweet[], options: {baseline?: Baseline; limit?: number; user?: User; label?: string} = {}): string {
  const baseline = options.baseline ?? getBaseline(tweets)
  const posts = options.limit ? tweets.slice(0, options.limit) : tweets
  const user = options.user
  const label = options.label
  const breakdown = describePosts(posts)
  const viewLabel = !label || label === 'all'
    ? (breakdown ? `all: ${breakdown}` : 'all')
    : label === 'posts' || label === 'quotes' || label === 'replies'
      ? (breakdown || label)
      : (breakdown ? `${label}: ${breakdown}` : label)
  const lines: string[] = []
  const platformLabel = detectPlatform().label

  if (user?.screen_name) {
    lines.push(`# MagicSync Analytics Export: ${user.name || user.screen_name} (@${user.screen_name})`)
    lines.push(`Platform: ${platformLabel}`)
    lines.push([
      typeof user.followers_count === 'number' ? `Followers: ${user.followers_count.toLocaleString()}` : null,
      `Sample: ${posts.length} posts${viewLabel ? ` (${viewLabel})` : ''}`,
      baseline.medianViews > 0 ? `Baseline (median views): ${formatCount(Math.round(baseline.medianViews), {useDecimal: true})}` : null,
    ].filter(Boolean).join(' | '))
  } else {
    lines.push(`# MagicSync Posts Export (${posts.length} posts${viewLabel ? ` · ${viewLabel}` : ''})`)
    lines.push(`Platform: ${platformLabel}`)
    if (baseline.medianViews > 0) lines.push(`Baseline (median views): ${formatCount(Math.round(baseline.medianViews), {useDecimal: true})}`)
  }

  lines.push('')
  posts.forEach((tweet, index) => {
    const metrics = getOutlier(tweet, baseline)
    const date = formatDate(tweet.created_at, 'YYYY-MM-DD')
    const type = postType(tweet)
    const title = postTypeTitle(tweet)
    const views = tweet.view_count || 0
    const likes = tweet.favorite_count || 0
    const reposts = (tweet.retweet_count || 0) + (tweet.quote_count || 0)
    const replies = tweet.reply_count || 0
    const bookmarks = tweet.bookmark_count || 0
    const mediaCount = tweet.entities?.media?.length || 0
    const url = postUrl(tweet, user?.screen_name)
    const scoreLabel = metrics.score > 0
      ? metrics.isBoosted
        ? `⚡ BOOSTED (${metrics.formatted} organic · ${metrics.rawViewsFormatted} paid views)`
        : `${metrics.score >= 2 ? '🔥 ' : ''}${metrics.formatted} outlier`
      : '-'
    lines.push(`## #${index + 1} · ${title} · ${scoreLabel} · ${formatCount(views, {useDecimal: true})} views · ${formatCount(likes, {useDecimal: true})} likes · ${formatCount(bookmarks, {useDecimal: true})} bookmarks (${date})`)
    lines.push(`- Metrics: Type: ${type} | ${views.toLocaleString()} views | ${likes.toLocaleString()} likes | ${reposts.toLocaleString()} RTs | ${replies.toLocaleString()} replies | ${bookmarks.toLocaleString()} bookmarks | ${metrics.engagementRate.toFixed(2)}% ER | ${metrics.bookmarkRate.toFixed(2)}% save rate | Media: ${mediaCount}${metrics.isBoosted ? ' | Distribution: Paid/Boosted' : ' | Distribution: Organic'}`)
    lines.push(`- URL: ${url}`)
    lines.push('')
    lines.push(getPlainText(tweet))
    lines.push('')
    lines.push('---')
    lines.push('')
  })
  return lines.join('\n').trim()
}

/** The "Copy Outlier Prompt for AI" payload. */
export function aiPrompt(tweets: Tweet[], options: {baseline?: Baseline; limit?: number; user?: User; label?: string} = {}): string {
  const baseline = options.baseline ?? getBaseline(tweets)
  const scored = tweets.map((tweet) => ({tweet, metrics: getOutlier(tweet, baseline)}))
  const organic = scored.filter((entry) => !entry.metrics.isBoosted)
  const boostedCount = scored.length - organic.length
  const ranked = [...(organic.length > 0 ? organic : scored)]
    .sort((a, b) => b.metrics.score - a.metrics.score || (b.tweet.view_count || 0) - (a.tweet.view_count || 0))
    .slice(0, options.limit ?? 20)
    .map((entry) => entry.tweet)
  const author = options.user?.screen_name ? `@${options.user.screen_name}` : 'this creator'
  const breakdown = describePosts(ranked)
  const platform = detectPlatform()
  const isInstagram = platform.id === 'instagram'
  const isLinkedIn = platform.id === 'linkedin'
  const platformName = platform.label
  const postTypes = isInstagram ? 'Post or Reel' : isLinkedIn ? 'Post or Article' : 'Post, Quote, or Reply'
  const postFormats = isInstagram ? 'standalone posts and reels' : isLinkedIn ? 'standalone posts and articles' : 'standalone posts, quote posts, or replies'
  const baselineLabel = baseline.medianViews > 0
    ? `relative to their median baseline of ${formatCount(Math.round(baseline.medianViews), {useDecimal: true})} views`
    : `relative to their median engagement baseline of ${formatCount(Math.round(baseline.medianEngagement), {useDecimal: true})}`
  return [
    `Below are the highest-performing **organic** outlier posts${breakdown ? ` (${breakdown})` : ''} from ${author} on ${platformName}, ranked by Organic Outlier Multiplier (${baselineLabel}${boostedCount > 0 ? `; ${boostedCount} paid/boosted posts were automatically excluded so paid reach doesn't skew the analysis` : ''}). Each entry is labeled with its post type (${postTypes}).`,
    '',
    'Use this dataset to:',
    `1. Identify the exact hook patterns, pacing, specificity, topic angles, and post formats (${postFormats}) that drive their biggest organic outliers and highest bookmark save rates.`,
    `2. Extract reusable post templates and voice rules across formats (opening line structure, ${isInstagram ? 'how they frame reels vs. standalone posts' : isLinkedIn ? 'how they frame articles vs. standalone posts' : 'how they frame quote commentary vs. standalone posts'}, sentence length, proof/numbers, contrast).`,
    `3. Help me brainstorm and draft new high-outlier ${isInstagram ? 'posts and reels' : isLinkedIn ? 'posts and articles' : 'posts, quote takes, and replies'} using these proven structures without generic AI filler.`,
    '',
    markdownForPosts(ranked, {...options, baseline, label: 'Top Organic Posts'}),
  ].join('\n')
}

function csvCell(value: unknown): string {
  let text = String(value ?? '')
  if (typeof value === 'string' && (/^[\t\r ]*[=+\-@]/.test(text) || /^[\t\r]/.test(text))) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadFile(file: File, name: string): void {
  const anchor = document.createElement('a')
  const url = URL.createObjectURL(file)
  anchor.href = url
  anchor.download = name || file.name
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  window.URL.revokeObjectURL(url)
}

export function exportCsv(tweets: Tweet[], options: {baseline?: Baseline; user?: User; label?: string} = {}): void {
  const baseline = options.baseline ?? getBaseline(tweets)
  const screenName = options.user?.screen_name || ''
  const header = [
    'rank', 'id', 'author', 'date', 'post_type', 'is_boosted', 'outlier_multiplier',
    'raw_views_multiplier', 'views', 'likes', 'retweets', 'replies', 'bookmarks',
    'engagement_rate_pct', 'bookmark_rate_pct', 'media_count', 'url', 'text',
  ]
  const rows = tweets.map((tweet, index) => {
    const metrics = getOutlier(tweet, baseline)
    const url = postUrl(tweet, screenName)
    return [
      index + 1,
      tweet.id,
      screenName ? `@${screenName}` : '',
      formatDate(tweet.created_at, 'YYYY-MM-DD HH:mm'),
      postType(tweet),
      metrics.isBoosted,
      Number(metrics.score.toFixed(2)),
      Number(metrics.rawViewsScore.toFixed(2)),
      tweet.view_count || 0,
      tweet.favorite_count || 0,
      (tweet.retweet_count || 0) + (tweet.quote_count || 0),
      tweet.reply_count || 0,
      tweet.bookmark_count || 0,
      Number(metrics.engagementRate.toFixed(2)),
      Number(metrics.bookmarkRate.toFixed(2)),
      tweet.entities?.media?.length || 0,
      url,
      getPlainText(tweet),
    ].map(csvCell).join(',')
  })
  const content = [header.join(','), ...rows].join('\n')
  const name = `${screenName || `${detectPlatform().id}-posts`}-posts-${formatDate(Date.now(), 'YYYY-MM-DD')}.csv`
  downloadFile(new File([content], name, {type: 'text/csv;charset=utf-8'}), name)
}

export function exportJson(tweets: Tweet[], options: {baseline?: Baseline; user?: User; label?: string} = {}): void {
  const baseline = options.baseline ?? getBaseline(tweets)
  const screenName = options.user?.screen_name || ''
  const payload = {
    exported_at: new Date().toISOString(),
    view: options.label || 'all',
    user: options.user ? {
      id: options.user.uid || options.user.id,
      screen_name: options.user.screen_name,
      name: options.user.name,
      followers_count: options.user.followers_count,
    } : undefined,
    baseline: {
      median_views: Math.round(baseline.medianViews),
      median_engagement: Math.round(baseline.medianEngagement),
      sample_size: baseline.sampleSize,
    },
    posts: tweets.map((tweet, index) => {
      const metrics = getOutlier(tweet, baseline)
      return {
        rank: index + 1,
        id: tweet.id,
        author: screenName ? `@${screenName}` : undefined,
        created_at: new Date(tweet.created_at).toISOString(),
        post_type: postType(tweet),
        is_boosted: metrics.isBoosted,
        boost_reason: metrics.boostReason,
        outlier_multiplier: Number(metrics.score.toFixed(2)),
        raw_views_multiplier: Number(metrics.rawViewsScore.toFixed(2)),
        outlier_formatted: metrics.formatted,
        outlier_tier: metrics.tier,
        views: tweet.view_count || 0,
        likes: tweet.favorite_count || 0,
        retweets: (tweet.retweet_count || 0) + (tweet.quote_count || 0),
        replies: tweet.reply_count || 0,
        bookmarks: tweet.bookmark_count || 0,
        engagement_rate_pct: Number(metrics.engagementRate.toFixed(2)),
        bookmark_rate_pct: Number(metrics.bookmarkRate.toFixed(2)),
        media_count: tweet.entities?.media?.length || 0,
        url: postUrl(tweet, screenName),
        text: getPlainText(tweet),
      }
    }),
  }
  const platformLabel = detectPlatform().id
  const name = `${screenName || `${platformLabel}-posts`}-posts-${formatDate(Date.now(), 'YYYY-MM-DD')}.json`
  downloadFile(new File([JSON.stringify(payload, null, 2)], name, {type: 'application/json;charset=utf-8'}), name)
}

/** Builds the "Share top outlier on X" text, including the 280-character fallback. */
export function shareText(tweets: Tweet[], baseline: Baseline, user?: User): string {
  const scored = tweets.map((tweet) => ({tweet, metrics: getOutlier(tweet, baseline)}))
  const organic = scored.filter((entry) => !entry.metrics.isBoosted && entry.metrics.score > 0)
  const ranked = (organic.length ? organic : scored.filter((entry) => entry.metrics.score > 0))
    .sort((a, b) => b.metrics.score - a.metrics.score)[0]
  const author = user?.screen_name ? `@${user.screen_name}` : 'a profile'
  const score = ranked?.metrics.formatted && ranked.metrics.formatted !== '-' ? ranked.metrics.formatted : ''
  const title = `Top organic post on ${author} (${detectPlatform().label})${score ? `: ${score}` : ''}`
  const excerpt = (ranked?.tweet.full_text || '').replace(/\s+/g, ' ').trim().slice(0, 140)
  const body = excerpt ? `${title}\n"${excerpt}"` : title
  const tagline = shareTagline()
  const full = `${body}${tagline}`
  return full.length > 280 ? `${title}${tagline}` : full
}

export {engagementWeight}
export {copyToClipboard} from './format'
