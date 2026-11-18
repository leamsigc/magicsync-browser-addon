import type {StatsSnapshot, TimelineCoverage, Tweet, User} from './types'

const DB_NAME = 'MagicSyncDatabase'
const DB_VERSION = 1131
const INDEX = '[user_id_str+created_at]'
const STATS_INDEX = '[tweet_id+ts]'
const STATS_THROTTLE_MS = 30 * 60 * 1000

let databasePromise: Promise<IDBDatabase | undefined> | undefined

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      const transaction = request.transaction
      if (!db.objectStoreNames.contains('users')) {
        db.createObjectStore('users', {keyPath: 'id', autoIncrement: true})
      }
      const tweets = db.objectStoreNames.contains('tweets')
        ? transaction!.objectStore('tweets')
        : db.createObjectStore('tweets', {keyPath: 'id'})
      if (!tweets.indexNames.contains(INDEX)) {
        tweets.createIndex(INDEX, ['user_id_str', 'created_at'])
      }
      if (!db.objectStoreNames.contains('timelineCoverage')) {
        db.createObjectStore('timelineCoverage', {keyPath: 'user_id'})
      }
      if (!db.objectStoreNames.contains('statsHistory')) {
        const history = db.createObjectStore('statsHistory', {keyPath: 'id'})
        history.createIndex(STATS_INDEX, ['tweet_id', 'ts'])
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        databasePromise = undefined
      }
      db.onclose = () => {
        databasePromise = undefined
      }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  })
}

export function getDatabase(): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined)
  if (!databasePromise) {
    databasePromise = openDatabase().catch((error) => {
      databasePromise = undefined
      throw error
    })
  }
  return databasePromise
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new DOMException('Aborted', 'AbortError'))
  })
}

async function run(stores: string | string[], mode: IDBTransactionMode, work: (transaction: IDBTransaction) => unknown | Promise<unknown>): Promise<void> {
  const db = await getDatabase()
  if (!db) return
  const transaction = db.transaction(stores, mode)
  const done = transactionDone(transaction)
  try {
    await work(transaction)
    await done
  } catch (error) {
    await done.catch(() => {})
    throw error
  }
}

function cursor(store: IDBObjectStore | IDBIndex, range: IDBKeyRange | null, direction: IDBCursorDirection, callback: (cursor: IDBCursorWithValue) => void | false): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = store.openCursor(range, direction)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
    request.onsuccess = () => {
      const result = request.result
      if (!result) {
        resolve()
        return
      }
      try {
        if (callback(result) === false) {
          resolve()
          return
        }
      } catch (error) {
        reject(error)
        return
      }
      result.continue()
    }
  })
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
    request.onsuccess = () => resolve(request.result)
  })
}

async function bulkPut(storeName: string, values: any[]): Promise<void> {
  if (values.length === 0) return
  await run(storeName, 'readwrite', (transaction) => {
    const store = transaction.objectStore(storeName)
    for (const value of values) store.put(value)
  })
}

export async function insertUsers(users: any[]): Promise<void> {
  if (!users?.length) return
  const cleaned = users.map(cleanUser).filter(Boolean).map((user: any) => ({...user, uid: user?.id}))
  await bulkPut('users', cleaned)
}

export async function getTweetsInRange(userId: string, from: number, to: number = Infinity): Promise<Tweet[]> {
  if (from > to) return []
  const tweets: Tweet[] = []
  await run('tweets', 'readonly', async (transaction) => {
    await cursor(
      transaction.objectStore('tweets').index(INDEX),
      IDBKeyRange.bound([userId, from], [userId, to]),
      'prev',
      (entry) => { tweets.push(entry.value) },
    )
  })
  return tweets
}

export async function saveTweetsAndCoverage(tweets: Tweet[], coverage: TimelineCoverage): Promise<void> {
  await run(['tweets', 'timelineCoverage'], 'readwrite', (transaction) => {
    const store = transaction.objectStore('tweets')
    for (const tweet of tweets) store.put(tweet)
    transaction.objectStore('timelineCoverage').put(coverage)
  })
}

export async function deleteUnseenTweetsInRange(userId: string, from: number, to: number, seen: Set<string>, includeReplies: boolean): Promise<string[]> {
  if (from >= to) return Promise.resolve([])
  const deleted: string[] = []
  await run('tweets', 'readwrite', async (transaction) => {
    await cursor(
      transaction.objectStore('tweets').index(INDEX),
      IDBKeyRange.bound([userId, from], [userId, to], from > 0, false),
      'next',
      (entry) => {
        const tweet = entry.value as Tweet
        if (!seen.has(tweet.id) && !(includeReplies && tweet.in_reply_to_status_id_str)) {
          deleted.push(tweet.id)
          entry.delete()
        }
      },
    )
  })
  return deleted
}

export async function reconcileGuestTopTweets(userId: string, seen: Set<string>): Promise<string[]> {
  const removed: string[] = []
  await run('tweets', 'readwrite', async (transaction) => {
    await cursor(
      transaction.objectStore('tweets').index(INDEX),
      IDBKeyRange.bound([userId, 0], [userId, Infinity]),
      'next',
      (entry) => {
        const tweet = entry.value as Tweet
        if (!tweet.guest_top || seen.has(tweet.id)) return
        removed.push(tweet.id)
        entry.delete()
      },
    )
  })
  return removed
}

export async function getTimelineCoverage(userId: string): Promise<TimelineCoverage | undefined> {
  let result: TimelineCoverage | undefined
  await run('timelineCoverage', 'readonly', async (transaction) => {
    result = await requestResult(transaction.objectStore('timelineCoverage').get(userId))
  })
  return result
}

export async function putTimelineCoverage(coverage: TimelineCoverage): Promise<void> {
  await bulkPut('timelineCoverage', [coverage])
}

export async function putUsers(users: User[]): Promise<void> {
  await bulkPut('users', users)
}

export async function bulkPutTweets(tweets: Tweet[]): Promise<void> {
  await bulkPut('tweets', tweets)
  await recordStatsSnapshots(tweets)
}

function statsOf(tweet: Tweet): Pick<StatsSnapshot, 'views' | 'likes' | 'reposts' | 'replies' | 'bookmarks'> {
  return {
    views: tweet.view_count || 0,
    likes: tweet.favorite_count || 0,
    reposts: (tweet.retweet_count || 0) + (tweet.quote_count || 0),
    replies: tweet.reply_count || 0,
    bookmarks: tweet.bookmark_count || 0,
  }
}

/** Records a timestamped stats snapshot per tweet, throttled to avoid write churn. */
export async function recordStatsSnapshots(tweets: Tweet[]): Promise<void> {
  if (!tweets.length) return
  const now = Date.now()
  try {
    await run('statsHistory', 'readwrite', async (transaction) => {
      const store = transaction.objectStore('statsHistory')
      const index = store.index(STATS_INDEX)
      for (const tweet of tweets) {
        if (!tweet.id) continue
        const stats = statsOf(tweet)
        // Record a new snapshot when stats changed; throttle to at most one
        // per STATS_THROTTLE_MS when nothing changed.
        const recent = await requestResult<StatsSnapshot[]>(
          index.getAll(IDBKeyRange.bound([tweet.id, now - STATS_THROTTLE_MS], [tweet.id, now])),
        )
        if (recent.length && sameStats(recent[recent.length - 1], stats)) continue
        const snapshot: StatsSnapshot = {id: `${tweet.id}_${now}`, tweet_id: tweet.id, ts: now, ...stats}
        store.put(snapshot)
      }
    })
  } catch { /* history is best-effort; never break tweet storage */ }
}

function sameStats(a: StatsSnapshot, b: Pick<StatsSnapshot, 'views' | 'likes' | 'reposts' | 'replies' | 'bookmarks'>): boolean {
  return a.views === b.views && a.likes === b.likes && a.reposts === b.reposts && a.replies === b.replies && a.bookmarks === b.bookmarks
}

/** Returns all recorded snapshots for a tweet, oldest first. */
export async function getStatsHistory(tweetId: string): Promise<StatsSnapshot[]> {
  const snapshots: StatsSnapshot[] = []
  try {
    await run('statsHistory', 'readonly', async (transaction) => {
      await cursor(
        transaction.objectStore('statsHistory').index(STATS_INDEX),
        IDBKeyRange.bound([tweetId, 0], [tweetId, Infinity]),
        'next',
        (entry) => { snapshots.push(entry.value) },
      )
    })
  } catch { /* ignore */ }
  return snapshots
}

/** Returns every recorded snapshot grouped by tweet, in a single read. */
export async function getAllStatsHistory(): Promise<Record<string, StatsSnapshot[]>> {
  const result: Record<string, StatsSnapshot[]> = {}
  try {
    await run('statsHistory', 'readonly', (transaction) => {
      const request = transaction.objectStore('statsHistory').getAll()
      request.onsuccess = () => {
        const rows = (request.result || []) as StatsSnapshot[]
        rows.sort((a, b) => a.ts - b.ts)
        for (const row of rows) (result[row.tweet_id] ||= []).push(row)
      }
    })
  } catch { /* ignore */ }
  return result
}

export async function findUser(predicate: (user: User) => boolean): Promise<User | undefined> {
  let result: User | undefined
  await run('users', 'readonly', async (transaction) => {
    await cursor(transaction.objectStore('users'), null, 'next', (entry) => {
      const user = entry.value as User
      if (predicate(user)) {
        result = user
        return false
      }
    })
  })
  return result
}

export function cleanTweet(raw: any): Tweet | undefined {
  if (!raw) return raw
  const {legacy, article, note_tweet, ...rest} = raw.tweet || raw
  const tweet = legacy || rest
  if (rest.views?.count) tweet.view_count = parseInt(rest.views.count)
  if (rest.quick_promote_eligibility) tweet.quick_promote_eligibility = rest.quick_promote_eligibility
  if (rest.quoted_status_result && !tweet.quoted_status_result) tweet.quoted_status_result = rest.quoted_status_result
  if (note_tweet) {
    const note = note_tweet.note_tweet_results.result
    tweet.full_text = note.text
    tweet.entities ||= {}
    Object.keys(note.entity_set).forEach((key) => {
      tweet.entities[key] = (tweet.entities[key] || []).concat(note.entity_set[key])
    })
  }
  delete tweet.core
  if (article) {
    const result = article.article_results.result
    tweet.full_text = `${result.title}\n${result.preview_text}`
    if (result.cover_media) {
      const info = result.cover_media.media_info
      tweet.entities ||= {media: []}
      tweet.entities.media ||= []
      tweet.entities.media.push({
        sizes: {large: {w: info.original_img_width, h: info.original_img_height}},
        media_url_https: info.original_img_url,
      })
    }
  }
  const retweet = tweet.retweeted_status_result?.result
  if (retweet) tweet.retweeted_status_id_str = (retweet.tweet || retweet).rest_id
  if (typeof tweet.view_count !== 'number' && tweet.retweeted_status_result?.result?.views?.count) {
    tweet.view_count = parseInt(tweet.retweeted_status_result.result.views.count)
    delete tweet.retweeted_status_result
  }
  return cleanUser(tweet)
}

export function cleanUser(raw: any): any | undefined {
  if (!raw) return raw
  const {legacy, core, avatar, ...rest} = raw
  rest.id = rest.rest_id || rest.id_str || rest.id?.toString()
  delete rest.__typename
  delete rest.id_str
  delete rest.rest_id
  const created = core?.created_at || legacy?.created_at || rest.created_at
  if (created) rest.created_at = new Date(created).getTime()
  return {
    ...rest,
    ...legacy,
    ...(core && {screen_name: core.screen_name, name: core.name}),
    ...(avatar && {profile_image_url_https: avatar.image_url}),
  }
}

export function uniqueById<T extends {id?: string; rest_id?: string}>(groups: T[][]): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const group of groups) {
    for (const item of group) {
      const id = item.rest_id || item.id
      if (!id || seen.has(id)) continue
      seen.add(id)
      result.push(item)
    }
  }
  return result
}

export function uniqueByIndex<T>(groups: T[][]): T[] {
  const seen = new Set<T>()
  const result: T[] = []
  for (const group of groups) {
    for (const item of group) {
      if (seen.has(item)) continue
      seen.add(item)
      result.push(item)
    }
  }
  return result
}
