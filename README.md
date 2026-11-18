<a href="https://extension.js.org" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/Powered%20by%20%7C%20Extension.js-0065e6" alt="Powered by Extension.js" align="right" /></a>

# MagicSync (magicsyncdotdev)

A Vue 3 + shadcn-vue reimplementation of the XOutlier browser extension. It ranks any X (Twitter) profile's posts by organic outlier score, highlights paid/boosted reach, and copies the top posts to AI, CSV, or JSON.

## Features

- Passive capture of X GraphQL timeline/profile responses with `x-client-transaction-id` signing.
- IndexedDB-backed timeline cache, coverage tracking, and full/quick resync from X.
- Shared community cache via the `magicsync.dev` background API (profile lookup + scan ingest).
- Sortable/searchable post table with outlier multipliers, post types, and engagement metrics.
- Hover post preview, one-click "Copy AI" markdown/prompt export, CSV/JSON export, and X share.
- Theme (system/dark/dim/light) and layout settings; profile-header "Outliers" button.

## Supported platforms

- **X / Twitter** (`x.com`, `twitter.com`) — full support including active timeline sync.
- **Instagram** (`instagram.com`) — passive capture of profile posts/reels while you browse. The same table, outlier scoring, sorting, exports, and stats-history are used. Instagram's profile payload exposes likes/comments but **not** view counts, so the outlier score falls back to engagement; the Views column shows `0`.
- **Facebook / LinkedIn** — adapter scaffolds exist in `src/content/lib/platform.ts` for the roadmap; they are not wired up yet.

Instagram collection relies on the page's own GraphQL traffic: open a profile and scroll so posts load. The panel fills automatically, and each subsequent visit records another stats snapshot (visible as a `+N` delta in the Views column).

### Base URL
Settings → Service → **Base URL** controls both the profile links (`<base>/<platform>/<handle>`) and the endpoint used for public scan uploads (`<base>/api/v1/ingest`, `<base>/api/v1/profile`). Default is `https://magicsync.dev/`. The value is shared with the background service worker via extension storage.

## Commands

```bash
pnpm install
pnpm dev
pnpm build
pnpm build:chrome
pnpm build:firefox
pnpm build:edge
pnpm preview
```

The project uses [pnpm](https://pnpm.io/) and commits `pnpm-lock.yaml` for reproducible installs. The Firefox build is written to `dist/firefox`.

## Install in Firefox

The Firefox build uses Manifest V2 (Firefox does not support Chromium's MV3 `world: MAIN` content scripts), so it is loaded as a temporary add-on through Firefox's debugging tools. This works in Firefox, Firefox Developer Edition, and Firefox ESR.

### Install from a built package (temporary / development)

1. Build the Firefox package:
   ```bash
   pnpm install
   pnpm build:firefox
   ```
2. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
3. Under **Temporary Extensions**, click **Load Temporary Add-on…**.
4. In the file picker, navigate to `dist/firefox/` and select **`manifest.json`**.
5. Firefox loads the extension immediately. You should see the MagicSync button on x.com/twitter.com pages and the service worker listed as running on the `about:debugging` page.
6. Visit `https://x.com` (or `https://twitter.com`) — open any profile and click **Outliers** next to the Follow/Following button, or click the floating MagicSync button in the top-right corner.

Temporary add-ons are removed when Firefox is closed, so repeat steps 2–4 after each restart.

### Rebuilding after code changes

After changing source, run `pnpm build:firefox` again, then in `about:debugging` click **Reload** on the MagicSync entry (or remove and re-load the temporary add-on). A full browser restart is not required for a reload.

### Firefox permissions and behavior

- The extension requests the `https://magicsync.dev/*` host permission for the shared profile/ingest API, and content-script matches only on `x.com`, `twitter.com`, and their `pro.` subdomains.
- `browser_specific_settings.gecko.id` is pinned in the manifest so the extension keeps the same ID across reloads.
- Because Firefox content scripts cannot run in the page's JS world via the manifest, the listener that intercepts X's GraphQL traffic is injected as a page script from the content script (and exposed through `web_accessible_resources`). On Chromium the manifest-injected copy runs first and the page-injected copy is a no-op, so behavior is identical across browsers.
- Signing in: use the X website normally in the same Firefox profile. The extension reads X's own cookies/CSRF token from the page, so no separate credentials are needed.

### Firefox troubleshooting

- **No button appears on X:** confirm you are on `https://x.com/*` or `https://twitter.com/*` (not a different domain), and that the add-on is enabled on `about:debugging`.
- **"Could not load this profile" / rate limit message:** X may throttle requests; log in to X, scroll the profile timeline to populate the local cache, then use the refresh button in the panel header.
- **CSP or script-injection errors in the console:** make sure you loaded the built `dist/firefox` directory and not the raw `src/` folder.
- To inspect the background script, use `about:debugging` → MagicSync → **Inspect** (opens the browser console/debugger).

## Learn more

[Extension.js docs](https://extension.js.org) · [shadcn-vue](https://www.shadcn-vue.com/)
