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
- **Facebook** (`facebook.com`) — passive capture of public profile Reels while you browse. Facebook exposes likes/comments/shares but not view counts, so the score falls back to engagement.
- **LinkedIn** (`linkedin.com`) — passive capture of public profile activity posts. Reactions, comments and reposts are available; impressions are shown only on your own posts, so other profiles use engagement-based scoring.

Instagram collection relies on the page's own GraphQL traffic: open a profile and scroll so posts load. The panel fills automatically, and each subsequent visit records another stats snapshot (visible as a `+N` delta in the Views column).

### Base URL
Settings → Service → **Base URL** controls both the profile links (`<base>/<platform>/<handle>`) and the endpoint used for public scan uploads (`<base>/api/v1/ingest`, `<base>/api/v1/profile`). Default is `https://magicsync.dev/`. The value is shared with the background service worker via extension storage.

## Download prebuilt packages

Every push to `main` rebuilds the extension for all supported browsers and attaches the ZIP packages to the [latest build release](https://github.com/leamsigc/magicsync-browser-addon/releases/tag/latest). Version tags (`v*`) publish a stable release. You can also download the workflow artifact from the [Actions](https://github.com/leamsigc/magicsync-browser-addon/actions) tab (requires a GitHub account).

| Package | Browsers | How to install |
| --- | --- | --- |
| `...-chrome.zip` | Chrome | Unzip → `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the unzipped folder |
| `...-chromium.zip` | Chromium | Unzip → `chrome://extensions` → **Load unpacked** |
| `...-edge.zip` | Microsoft Edge | Unzip → `edge://extensions` → enable **Developer mode** → **Load unpacked** |
| `...-brave.zip` | Brave | Unzip → `brave://extensions` → enable **Developer mode** → **Load unpacked** |
| `...-opera.zip` | Opera | Unzip → `opera://extensions` → enable **Developer mode** → **Load unpacked** |
| `...-vivaldi.zip` | Vivaldi | Unzip → `vivaldi://extensions` → enable **Developer mode** → **Load unpacked** |
| `...-yandex.zip` | Yandex Browser | Unzip → `browser://extensions` → enable **Developer mode** → **Load unpacked** |
| `...-firefox.zip` | Firefox | Unzip → `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `manifest.json` |
| `...-waterfox.zip` | Waterfox | Same as Firefox |
| `...-librewolf.zip` | LibreWolf | Same as Firefox |
| `...-zen.zip` | Zen Browser | Same as Firefox |
| `...-floorp.zip` | Floorp | Same as Firefox |

Each release also includes `SHA256SUMS.txt` so you can verify a download, plus an AMO source archive for the Firefox submission.

Chromium-based packages use Manifest V3. Firefox-based packages use Manifest V2, which Firefox loads as a temporary add-on; a permanent Firefox install requires signing through [addons.mozilla.org](https://addons.mozilla.org/developers/). Safari is not included because it requires macOS/Xcode and cannot be installed from a ZIP.

## Commands

```bash
pnpm install
pnpm dev
pnpm build
pnpm build:chrome
pnpm build:firefox
pnpm build:edge
pnpm build:all   # every supported browser → release/*.zip + SHA256SUMS.txt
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

- The extension requests the `https://magicsync.dev/*` host permission for the shared profile/ingest API, and `<all_urls>` so the user can point the Base URL at a self-hosted server. Content-script matches cover only `x.com`, `twitter.com`, `instagram.com`, `facebook.com` and `linkedin.com` (plus their `pro.`, `www.` and `m.` variants).
- `browser_specific_settings.gecko.id` is pinned in the manifest so the extension keeps the same ID across reloads.
- The listener that intercepts the page's GraphQL traffic is declared in the manifest with `world: MAIN` (Firefox 128+), so it runs in the page's JS world without injecting a remote script.
- Signing in: use the X website normally in the same Firefox profile. For a full timeline the extension reads X's own CSRF cookie and uses it for requests to x.com only; it is never sent to MagicSync.

### Firefox troubleshooting

- **No button appears on X:** confirm you are on `https://x.com/*` or `https://twitter.com/*` (not a different domain), and that the add-on is enabled on `about:debugging`.
- **"Could not load this profile" / rate limit message:** X may throttle requests; log in to X, scroll the profile timeline to populate the local cache, then use the refresh button in the panel header.
- **CSP or script-injection errors in the console:** make sure you loaded the built `dist/firefox` directory and not the raw `src/` folder.
- To inspect the background script, use `about:debugging` → MagicSync → **Inspect** (opens the browser console/debugger).

## Privacy

The extension reads public profile and post data on the supported sites and, when **Share public scans** is on, uploads it to the MagicSync community cache. See [PRIVACY.md](PRIVACY.md) for the full policy and the controls.

## Learn more

[Extension.js docs](https://extension.js.org) · [shadcn-vue](https://www.shadcn-vue.com/)
