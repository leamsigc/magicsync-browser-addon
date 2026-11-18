# Master Prompt: Add Instagram Profile Support

> Copy everything below the `---` into a new agent session (with this repo checked out) to implement Instagram support. It is written against the **actual** architecture of this codebase, not a generic description.

---

## 1. Goal

Extend the existing browser extension so that, in addition to X/Twitter profiles, it supports **Instagram profiles** using the **exact same UI, table, analytics, and stats-history features**. A user visiting `https://www.instagram.com/<username>/` should see the MagicSync panel with the Outliers table showing that profile's top posts (reels/posts), with the same outlier scoring, sorting, filtering, CSV/JSON/AI copy, hover previews, and "Stats over time" history.

**Hard constraints:**
- Do **not** fork the UI. `PostTable.vue`, `PostRow.vue`, `TweetCard.vue`, `PostsPanel.vue`, `MainPanel.vue`, `CopyMenu.vue`, `PostTypeTabs.vue`, and all `components/ui/*` must remain shared by both platforms. Make them platform-agnostic rather than duplicating them.
- Do **not** break X support. Everything must keep working on `x.com` / `twitter.com` exactly as it does today.
- Preserve the custom Vue SFC build setup (`vue-sfc-loader.cjs` + `extension.config.js`). Do not switch bundlers/frameworks.
- Keep the existing data model shape (`Tweet`, `User`, `Baseline`, `Outlier`, `StatsSnapshot`) as the canonical internal representation. Instagram data must be normalized into these types at the ingestion boundary.

---

## 2. Current architecture (read these files first)

Understand the full X data path before changing anything:

1. **`src/listener.js`** — Page-world (`world: MAIN`) script. Monkeypatches `window.fetch` and `XMLHttpRequest.prototype.open/send`, matches URLs with a regex of GraphQL operation names, and forwards `{caller: '__x_gql__', op, queryId, text, userId, requestCursor, limit}` via `window.postMessage`. Also handles `{caller: '__x__', type: 'drain_gql'}`.
2. **`src/manifest.json`** — Two content scripts: `listener.js` at `document_start` in `world: MAIN`, and `content/scripts.ts` at `document_end`. Content-script `matches` are restricted to X domains.
3. **`src/content/scripts.ts`** — Mounts the Vue app into `#__ms_root__`, injects styles, calls `installGqlListener()`, `installBodyTweaks()`, `installProfileButtons()`.
4. **`src/content/lib/scan.ts`** — `installGqlListener()` receives `__x_gql__` messages, dedupes by fingerprint, parses with `parseProfileTimeline()`/`parseProfile()`, saves via `insertUsers()`/`bulkPutTweets()`, dispatches `ms-passive-user` / `ms-passive-tweets`. `syncForUser()` drives active pagination (`syncTimeline`) using `TIMELINE_OPS`; uses `REFRESH_PAGES/QUICK_PAGES/PAGE_DELAY`, `pickOperation()` rate-limit rotation, `requestLog`.
5. **`src/content/lib/api.ts`** — GraphQL operation constants and query IDs, `graphqlRequest()` (bearer token, `x-csrf-token`, `x-client-transaction-id` via `signer.ts`), `parseProfileTimeline`, `parseProfile`, `fetchProfileByScreenName`, `guestProfile`, `guestTopTweets`, `fetchTimelinePage`, `fetchThread`, `searchTweets`, `rateLimitFromHeaders`, `updateQueryIds`.
6. **`src/content/lib/db.ts`** — IndexedDB `MagicSyncDatabase` v1131, stores `users`, `tweets` (index `[user_id_str+created_at]`), `timelineCoverage`, `statsHistory` (index `[tweet_id+ts]`). `bulkPutTweets()` also records throttled stats snapshots.
7. **`src/content/lib/types.ts`** — `Tweet`, `User`, `Baseline`, `Outlier`, `StatsSnapshot`, `TimelineCoverage`, `AppProps`.
8. **`src/content/lib/useData.ts`** — Orchestrates `load()`, `resolveUser()`, period handling (`selectPeriod`, `-1` = All time), `tweetCache`, generation counters, passive events, `publishLocalScan()`.
9. **`src/content/lib/analytics.ts`** — `getBaseline()`, `getOutlier()`, `engagementWeight()`, `isPromoted()` -> outlier score/tier.
10. **`src/content/lib/format.ts`** — `screenNameFromPath()` / `currentScreenName()` (X URL parsing), `isProtectedPath()`, `postType()`, `isReply()`, `isQuote()`, `relativeTime()`, `formatCount()`, `markdownForPost()`, etc.
11. **`src/content/components/profileButton.ts`** + **`ProfileButton.vue`** — Injects the "Outliers" button into X's profile header via `[data-testid="primaryColumn"]` observation.
12. **`src/content/lib/store.ts`** — `appProps` (persisted to localStorage `__MS_VISION__PROPS`), `appSize`, breakpoints, `getFetchLimit()`.

**Key invariants currently relied upon:**
- A tweet's author is matched by `tweet.user_id_str === userId`.
- `created_at` is a **number** (epoch ms); DB index range queries depend on it.
- `tweet.id` is a string of digits (`/^\d{10,25}$/` in publish logic).
- `full_text`, `view_count`, `favorite_count`, `retweet_count`, `reply_count`, `bookmark_count` drive analytics and the table.
- `isRetweet`/`isReply`/`isQuote` in `format.ts` determine post-type tabs.

---

## 3. Introduce a Platform Abstraction

Create **`src/content/lib/platform.ts`** (new file) as the single source of truth for platform-specific behavior. Everything below should consult it instead of hardcoding X.

```ts
export type PlatformId = 'x' | 'instagram'

export interface PlatformAdapter {
  id: PlatformId
  matchesHost(hostname: string): boolean
  profileHandleFromPath(pathname: string): string | null
  isProtectedPath(pathname: string): boolean
  // GraphQL / network interception
  capturePatterns: RegExp[]                 // URL patterns for the MAIN-world listener
  parseTimeline(payload: any, userId: string): {tweets: Tweet[]; users: User[]; cursor?: string}
  parseProfile(payload: any): User | null
  // Active sync
  buildTimelineRequest(userId: string, cursor?: string, page?: number): {url: string; init?: RequestInit}
  extractRateLimit(headers: Headers): RateLimit | undefined
  // UI injection
  profileHeaderSelector: string             // element to attach the Outliers button to
  profileButtonAnchor(): {parent: Element; before?: Element} | undefined
  // Misc
  buildPostUrl(handle: string, postId: string): string
  buildProfileUrl(handle: string): string
}
```

Implement `xAdapter` (move the existing logic from `api.ts`, `format.ts`, `scan.ts`, `profileButton.ts` into it — keep re-exports so callers don't all change at once) and `instagramAdapter`. Add:

```ts
export function detectPlatform(): PlatformAdapter  // by location.hostname
export const platform: PlatformAdapter = detectPlatform()
```

Then progressively replace direct X calls in the consumers with `platform.*`. Do this **incrementally**, running `pnpm exec tsc --noEmit` after each file.

---

## 4. Instagram technical notes (implement against real responses)

**Do not guess.** Before writing parsers, capture **real** Instagram GraphQL responses via chrome-devtools MCP (the same technique used to debug X in this repo):

1. Open `https://www.instagram.com/<a-public-profile>/` in the browser with the extension loaded.
2. Use `chrome-devtools` `list_network_requests` / `get_network_request` to find the profile timeline calls. Instagram's web app typically uses:
   - `https://www.instagram.com/api/graphql` with `doc_id` + `variables` (POST), operation names like `PolarisProfilePostsQuery`, `PolarisProfilePostsTabbedContentQuery`, `PolarisProfileRootQuery` (names/IDs rotate — **extract them from live traffic, do not hardcode stale IDs**).
   - Response shape is `data.xdt_api__v1__feed__user_timeline_graphql_connection.edges[]` (or similar), each `edge.node` containing `id`, `taken_at_timestamp`, `edge_liked_by.count`, `edge_media_preview_like.count`, `edge_media_to_comment.count`, `video_view_count`, `display_url`, `edge_media_to_caption.edges[0].node.text`, `owner`, `shortcode`.
   - Profile info: `data.xdt_api__v1__user__profile__with_id` / `..._profile_root_profile` containing `id` (numeric, not a shortcode), `username`, `full_name`, `biography`, `followers_count`, `follows_count`, `media_count`, `profile_pic_url`, `is_verified`.
3. Save representative JSON responses to `/tmp/opencode/` and write parsers that map them into `Tweet`/`User`.

**Authentication:** Instagram's web client sends session cookies plus `x-ig-app-id` (the public web app ID, e.g. `936619743392459`) and `x-csrftoken` (cookie `csrftoken`). Read cookies from `document.cookie` (same-origin, already the pattern in `readCookies()`). For the active sync you can call the same `/api/graphql` endpoint from the content script with `{credentials: 'include'}`; mirror `graphqlRequest()` into an `instagramRequest()`.

**Normalization mapping (Instagram → internal `Tweet`):**
| Internal field | Instagram source |
|---|---|
| `id` | `node.id` (numeric string) |
| `user_id_str` | `node.owner.id` (must equal profile `id`) |
| `created_at` | `node.taken_at_timestamp * 1000` (number!) |
| `full_text` | caption text or `''` (videos/reels may have no caption) |
| `view_count` | `node.video_view_count ?? node.video_versions ? ... : media_playback_url` — try `video_view_count`, fall back to `edge_liked_by.count` for images so outlier scoring still works |
| `favorite_count` | `node.edge_liked_by?.count` |
| `retweet_count` | `0` (no reposts on Instagram) |
| `quote_count` | `0` |
| `reply_count` | `node.edge_media_to_comment?.count` |
| `bookmark_count` | `node.edge_media_saved?.count ?? 0` (often unavailable → 0) |
| `entities.media` | map `display_url` / `video_versions[0].url` into `TweetMedia` |
| `is_quote_status` / `in_reply_to_*` | `false` / undefined (no such concepts) |

`User` mapping: `id` = numeric `pk`/`id`, `screen_name` = `username`, `name` = `full_name`, `description` = `biography`, `followers_count` = `followers_count`, `friends_count` = `follows_count`, `statuses_count` = `media_count`, `profile_image_url_https` = `profile_pic_url`, `verified` = `is_verified`.

**Important:** keep `id` numeric-only; the community-cache publish logic validates `/^\d{10,25}$/`. Instagram IDs are numeric, so this still works. Do not change that regex.

---

## 5. File-by-file change plan

### Build / manifest
- `src/manifest.json`: add `https://www.instagram.com/*` and `https://instagram.com/*` to **both** content-script `matches` arrays and to `host_permissions` for the API host if needed (`https://www.instagram.com/*`).
- Keep `world: MAIN` on the listener. Add Instagram URL patterns to the listener's capture logic (see below).
- Do **not** add `web_accessible_resources` back (it was removed to stop an extension-CSP error).

### `src/listener.js`
- Generalize the operation regex: currently a single `p` regex for X GraphQL. Add an Instagram pattern (e.g. `/instagram\.com\/api\/graphql/`) and emit a `platform: 'instagram'` field on the forwarded message. Keep the existing message shape so `scan.ts` can route by `platform`.
- Preserve the `__msListenerInstalled` guard, `drain_gql` handling, and the no-history-hack behavior.

### `src/content/lib/api.ts`
- Keep all X functions intact. Add `instagramRequest()` and `parseInstagramTimeline()` / `parseInstagramProfile()` in a new `src/content/lib/instagram-api.ts` (cleaner separation), re-exported from `api.ts` or called through `platformAdapter`.
- `updateQueryIds()` currently updates X query IDs from captured messages; do not let Instagram doc_ids corrupt it — route by `platform`.

### `src/content/lib/scan.ts`
- In `handleGqlMessage()`: route by `message.platform ?? 'x'` to the correct parser.
- `saveCapturedTweets()` writes into the **same** IndexedDB stores — no schema change required for basic support (but see step 6).
- `syncForUser()` / `syncTimeline()`: accept an adapter so Instagram uses its own request builder and rate-limit extraction. Instagram has different pagination (`page_info.end_cursor`, `has_next_page`) — map that to `{tweets, cursor}` in the fetchPage callback.
- **Do not reintroduce `deleteUnseenTweetsInRange()`** (it was deliberately removed because it deleted valid posts).

### `src/content/lib/format.ts`
- `screenNameFromPath()` must handle `/<username>/` and `/<username>/reels/`, `/<username>/posts/`, `/<username>/tagged/` on Instagram. Delegate to `platform.profileHandleFromPath()`.
- `currentScreenName()` already builds on it.
- `isProtectedPath()` must treat Instagram paths like `/explore/`, `/reels/`, `/direct/`, `/accounts/*` as protected so the floating button hides there.
- `postType()` / `isReply()` / `isQuote()` should return `tweet`/`false`/`false` for Instagram posts (or add `'reel'` as a post type if the UI tabs are extended — see step 7).

### `src/content/components/profileButton.ts`
- Observe `platform.profileHeaderSelector` (Instagram: the profile header section — find the real selector in live DOM, likely `header` or `[data-testid]` inside the profile root). Use the same debounce + mount/unmount pattern.
- `ProfileButton.vue` already deep-links to `SITE_URL/u/<handle>` — keep it; optionally add a platform query param (`?platform=instagram`) so the website can differentiate.

### `src/content/lib/store.ts`
- Add `platform: PlatformId` to `AppProps` (optional, persisted) if the settings/UI needs to remember the last platform. Default from `detectPlatform()`.
- Keep breakpoints/appSize unchanged — the resized panel works for both.

### UI components (minimal changes)
- `PostsPanel.vue`, `PostTable.vue`, `PostRow.vue`, `TweetCard.vue`, `CopyMenu.vue`, `PostTypeTabs.vue`: make labels generic where they currently say "post"/"tweet" only if necessary; prefer generic wording ("posts" already used in most places). Metric icons in the table header are already platform-neutral.
- `RefreshButton.vue` uses GraphQL op names for X — route through adapter for Instagram.
- Keep `Stats over time` exactly as-is — `db.ts` is platform-agnostic (keyed by tweet id + ts), so Instagram posts get history for free.
- `WelcomeScreen.vue` / `SettingsPanel.vue`: update the one or two X-specific strings (e.g. "X may be rate limiting", "Log in to X") to use a platform label.

### Multi-platform DB (see next section)
- Decide whether X and Instagram share the `tweets` store (simplest: yes, since IDs are numeric and `user_id_str` disambiguates authors) or add a `platform` field. **Recommendation:** add an optional `platform?: PlatformId` field to `Tweet` and `User`, defaulting to `'x'`, and include it in the DB index key only if collisions are observed. Keep DB version bump minimal (v1132) with a no-op upgrade if no schema change.

---

## 6. Data model / storage decision

Instagram and X IDs are both numeric strings, and `user_id_str` uniquely identifies the author, so **no new object stores are required**. Add `platform?: PlatformId` to `Tweet` and `User` for clarity and for the community-cache publisher (`publishScan`) to tag payloads. Keep the existing index `[user_id_str+created_at]`. If an ID collision is ever observed, migrate the index to `[platform+user_id_str+created_at]` in a **new** DB version with a proper upgrade path — do not silently break existing data.

---

## 7. Outlier analytics for Instagram

`getBaseline()` / `getOutlier()` are generic and can be reused unchanged, **but**:
- Instagram has no reposts, quotes, or bookmarks (often). `engagementWeight()` will still work (zeros are fine).
- Because image posts may lack `view_count`, decide and document a fallback (suggested: use `edge_liked_by.count` as a proxy, clearly noted in the tooltip). Do not produce `NaN`/`Infinity` scores.
- Post-type tabs: if you add a `reel` type, extend `postType()` return union, `postTypeLabel()`, and `PostTypeTabs.vue` options — but keep the table rendering untouched. Otherwise leave tabs as-is (all posts become type `tweet`).

---

## 8. Verification (must do before reporting done)

1. `pnpm exec tsc --noEmit` — clean.
2. `pnpm build:chrome` and `pnpm build:firefox` — both succeed.
3. Using chrome-devtools MCP, load a public Instagram profile and confirm:
   - The MagicSync floating button + profile-header "Outliers" button appear.
   - `window.__msListenerInstalled === true` and `__x_gql__`-style messages with `platform: 'instagram'` are captured (log counts via an injected message listener).
   - IndexedDB `MagicSyncDatabase` gains tweets whose `user_id_str` equals the Instagram profile's numeric `id` and whose `created_at` is a number.
   - The panel table shows rows, outlier scores, sorting, search, and post-type tabs (unlike the earlier X bug where 0 tweets were stored).
   - Hovering a row shows the post preview with "Stats over time" after a second check.
   - Copy AI / CSV / JSON exports produce sensible text (no `undefined` fields).
4. Re-verify an X profile: all existing behavior still works (posts load, menus open above the table, sidebar/chatbox hiding works, resize handle works, tabs persist in empty states).
5. Console check: no **new** errors originating from the extension. (X's own CSP/unload errors are page-side and pre-existing; ignore them. The extension-CSP `sha256-LNQVrmWKE8VgP8z9FR3czoHwXuRoujOaNuWVAV5k+J4=` error must stay gone — do not re-add `web_accessible_resources` or the inline listener injection.)

---

## 9. Deliverables

- Working Instagram profile support in both Chrome and Firefox builds.
- New/modified files: `platform.ts`, `instagram-api.ts`, plus targeted edits listed in step 5.
- Update `README.md` with an "Instagram" section (supported paths, how to install, caveats about rate limits / view counts for image posts).
- Do **not** commit or tag. Report the diff and verification results when done.

---

## 10. Style rules (from this repo)

- Keep the existing code style: no semicolons in `.ts`/`.vue`, single quotes, 2-space indentation.
- Prefer small surgical changes; avoid rewriting whole files.
- Add comments only where intent is non-obvious (e.g. why a fallback view-count proxy is used).
- Never modify `vue-sfc-loader.cjs` or `extension.config.js` unless a build error requires it.
