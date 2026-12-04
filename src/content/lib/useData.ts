import {computed, ref} from 'vue'
import {fetchProfileByScreenName, guestProfile, guestTopTweets, fetchUsersByIds} from './api'
import {findUser, getTweetsInRange, putUsers} from './db'
import {currentScreenName, readCookies} from './format'
import {getCachedProfile, getTweetsInRange as scanTweets, limitStatus, publishLocalScan, PASSIVE_TWEETS_EVENT, PASSIVE_USER_EVENT, REFRESH_DATA_EVENT, syncForUser, trackDeleted} from './scan'
import {appProps, getAppProps, updateAppProps, visible} from './store'
import type {Tweet, User} from './types'
import {detectPlatform} from './platform'

function daysAgo(days: number): Date {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(0, 0, 0, 0)
  return date
}

export function isLoggedIn(): boolean {
  try {
    const platform = detectPlatform().id
    if (platform === 'instagram') {
      return /(?:^|;\s*)(sessionid|ds_user_id)=/.test(document.cookie)
    }
    if (platform === 'linkedin') {
      return /(?:^|;\s*)li_at=/.test(document.cookie)
    }
    if (platform === 'facebook') {
      return /(?:^|;\s*)c_user=/.test(document.cookie)
    }
    const twid = readCookies().twid
    if (typeof twid === 'string' && twid.startsWith('u=')) return true
    return !!document.cookie.match(/(?:^|;\s*)gt=/)
  } catch {
    return false
  }
}

export const period = ref<number>(typeof appProps.period === 'number' ? appProps.period : -1)
export const actualPeriod = ref<number>(period.value)
export const fromDate = computed(() => daysAgo(actualPeriod.value === -1 ? 180 : actualPeriod.value))
export const tweets = ref<Tweet[]>([])
export const busy = ref(false)
export const partial = ref(false)
export const user = ref<User | null | undefined>(undefined)
export const fetchError = ref('')
export const refreshKey = ref(0)

const userCache = new Map<string, User>()
const tweetCache = new Map<string, {tweets: Tweet[]; partial: boolean}>()
let generation = 0

export const periodOptions = [
  {label: 'Today', value: 0},
  {label: 'Last 7 days', value: 7},
  {label: 'Last 14 days', value: 14},
  {label: 'Last 30 days', value: 30},
  {label: 'Last 60 days', value: 60},
  {label: 'Last 90 days', value: 90},
  {label: 'Last 180 days', value: 180},
  {label: 'Last 365 days', value: 365},
  {label: 'All time', value: -1},
]

function keyFor(name: string, days: number): string {
  return `${name.toLowerCase()}_${days}`
}

async function resolveUser(screenName?: string): Promise<User | null> {
  const name = (screenName || currentScreenName() || appProps.screen_name || '').replace(/^@/, '').trim()
  const props = getAppProps()
  if (!name) {
    if (!isLoggedIn()) return null
    if (props.user?.screen_name && props.user.id) return props.user
    const twid = readCookies().twid
    if (typeof twid === 'string' && twid.startsWith('u=')) {
      const id = twid.substring(2)
      const found = await fetchUsersByIds([id]).catch(() => ({users: [] as User[]}))
      return found.users[0] || null
    }
    return props.user || null
  }

  const lower = name.toLowerCase()
  if (userCache.has(lower)) return userCache.get(lower)!
  if (props.user?.screen_name?.toLowerCase() === lower && props.user.id) return props.user
  const local = await findUser((candidate) => candidate.screen_name?.toLowerCase() === lower).catch(() => undefined)
  if (local?.id) {
    userCache.set(lower, local)
    return local
  }
  const cached = await getCachedProfile(name)
  if (cached?.profile?.id) {
    const resolved = cached.profile as User
    userCache.set(lower, resolved)
    await putUsers([{...resolved, uid: resolved.id}]).catch(() => {})
    return resolved
  }
  if (detectPlatform().id === 'x') {
    if (isLoggedIn()) {
      const remote = await fetchProfileByScreenName(name).then((result) => result.user).catch(() => undefined)
      if (remote?.id) {
        const resolved = {...remote, uid: remote.id}
        userCache.set(lower, resolved)
        await putUsers([resolved]).catch(() => {})
        return resolved
      }
    }
    const guest = await guestProfile(name).catch(() => null)
    if (guest?.id) {
      userCache.set(lower, guest)
      return guest
    }
  }
  // Instagram/LinkedIn have no profile API in the extension. The handle in the
  // URL is a stable id — synthesize a user from it so a scan can load without
  // waiting for a passive capture event (which can race the initial load).
  const platform = detectPlatform()
  if (platform.id !== 'x' && /^[A-Za-z0-9._-]{1,100}$/.test(name)) {
    const synthetic: User = {
      id: name,
      uid: name,
      platform: platform.id,
      screen_name: name,
      name,
    }
    userCache.set(lower, synthetic)
    await putUsers([synthetic]).catch(() => {})
    return synthetic
  }
  return null
}

async function load(options: {screenName?: string; nperiod?: number; force?: boolean} = {}): Promise<void> {
  const token = ++generation
  const isCurrent = () => token === generation
  busy.value = true
  fetchError.value = ''

  try {
    const name = (options.screenName || currentScreenName() || appProps.screen_name || '').replace(/^@/, '').trim()
    const days = options.nperiod ?? period.value
    const resolved = await resolveUser(name)
    if (!isCurrent()) return
    if (!resolved) {
      const status = limitStatus()
      user.value = null
      tweets.value = []
      fetchError.value = status.limited
        ? `X rate limit reached (resets in ~${status.resetMinutes} min). Scroll the profile timeline to load posts.`
        : 'Could not load this profile.'
      return
    }
    user.value = resolved
    userCache.set(resolved.screen_name.toLowerCase(), resolved)
    if (resolved.screen_name && resolved.screen_name.toLowerCase() !== appProps.screen_name?.toLowerCase()) {
      updateAppProps({screen_name: resolved.screen_name, user: resolved})
    }

    const cacheKey = keyFor(resolved.screen_name, days)
    const start = days === -1 ? 0 : daysAgo(days).getTime()
    const cached = tweetCache.get(cacheKey)
    if (cached && !options.force) {
      tweets.value = cached.tweets
      partial.value = cached.partial
      return
    }

    const id = resolved.uid || resolved.id
    let local = await getTweetsInRange(id, start).catch(() => [])
    if (!isCurrent()) return
    partial.value = true
    tweets.value = local

    const platform = detectPlatform()
    if (platform.id === 'x') {
      if (!local.length) {
        const shared = await getCachedProfile(resolved.screen_name)
        if (shared?.tweets?.length) {
          local = shared.tweets.filter((tweet) => tweet.created_at >= start)
          tweets.value = local
        }
      }

      if (!local.length) {
        const guest = await guestTopTweets(id).catch(() => [])
        if (!isCurrent()) return
        if (guest.length) {
          local = guest.filter((tweet) => tweet.created_at >= start)
          tweets.value = local
        }
      }
    }

    if (platform.supportsActiveSync && isLoggedIn() && id) {
      const refreshFrom = days === -1 ? daysAgo(180).getTime() : start
      const result = await syncForUser(id, start, refreshFrom, (update) => {
        if (!isCurrent()) return
        tweets.value = update.tweets
        partial.value = update.partial
      })
      if (!isCurrent()) return
      local = result.tweets
      partial.value = result.partial
    }

    // Share public scans for every platform (X uses active sync; Instagram
    // relies on passive capture, but its cached posts are still worth sharing).
    publishLocalScan(resolved).catch(() => {})

    tweets.value = local
    tweetCache.set(cacheKey, {tweets: local, partial: partial.value})
  } catch (error) {
    if (isCurrent()) {
      console.error('[MagicSync] Failed to load activity:', error)
      const status = limitStatus()
      fetchError.value = status.limited
        ? `X rate limit reached (resets in ~${status.resetMinutes} min). Scroll the profile timeline to load posts.`
        : 'Could not load this profile.'
    }
  } finally {
    if (isCurrent()) busy.value = false
  }
}

async function refreshFromPassive(): Promise<void> {
  const current = user.value
  if (!current?.id) return
  const id = current.uid || current.id
  // Must match load(): "All time" means everything, not the 180-day fallback
  // used by fromDate (which would silently drop older captured posts).
  const start = actualPeriod.value === -1 ? 0 : fromDate.value.getTime()
  const found = await scanTweets(id, start).catch(() => [])
  if (!found.length) return
  const key = keyFor(current.screen_name, actualPeriod.value)
  tweetCache.set(key, {tweets: found, partial: true})
  tweets.value = found
  fetchError.value = ''
  publishLocalScan(current).catch(() => {})
}

let initialized = false

export function initData(): () => void {
  if (initialized) return () => {}
  initialized = true

  const onUser = (event: Event) => {
    const detail = (event as CustomEvent).detail as User
    if (!detail?.id || !detail.screen_name) return
    const key = detail.screen_name.toLowerCase()
    const existing = userCache.get(key)
    userCache.set(key, existing ? {...existing, ...detail} : detail)
    const current = user.value
    if (current?.screen_name?.toLowerCase() === key) {
      user.value = {...current, ...detail}
    } else if (!current && !busy.value) {
      load({screenName: detail.screen_name})
    }
  }
  const onTweets = () => { refreshFromPassive().catch(() => {}) }
  const onRefresh = (event: Event) => {
    const days = (event as CustomEvent).detail?.periodDays
    if (typeof days === 'number') {
      selectPeriod(days)
    } else {
      refreshKey.value += 1
      load({force: true}).catch(() => {})
    }
  }

  window.addEventListener(PASSIVE_USER_EVENT, onUser)
  window.addEventListener(PASSIVE_TWEETS_EVENT, onTweets)
  window.addEventListener(REFRESH_DATA_EVENT, onRefresh)

  load().catch(() => {})

  return () => {
    window.removeEventListener(PASSIVE_USER_EVENT, onUser)
    window.removeEventListener(PASSIVE_TWEETS_EVENT, onTweets)
    window.removeEventListener(REFRESH_DATA_EVENT, onRefresh)
    initialized = false
  }
}

export function selectPeriod(days: number): void {
  period.value = days
  actualPeriod.value = days
  updateAppProps({period: days})
  refreshKey.value += 1
  load({nperiod: days}).catch(() => {})
}

export function retryFetch(): void {
  fetchError.value = ''
  load({force: true}).catch(() => {})
}

export function openPanel(): void {
  visible.value = true
  updateAppProps({visible: true})
}

export {visible, appProps, trackDeleted}
