# Store metadata

Listing material for the Chrome Web Store, Firefox Add-ons (AMO), Edge
Add-ons and the Mac App Store. Keep it current as the code changes. A line
marked TODO is a fact only the owner can supply; a value that still starts
with TODO is skipped, not sent. Items a store takes only on its own dashboard
(Chrome promo tiles and data-use answers, Edge logo, tiles and properties,
Apple's App Privacy and age rating) stay by hand and are listed under each
store below. The HTML comments carry each field's format and limits, and the
readers ignore them.

Last updated: 2026-12-04

## Listing

- Name: magicsyncdotdev
  <!-- The store title, 100 characters at most on every store. -->
- Summary: Rank any public X, Instagram, Facebook or LinkedIn profile's top organic posts and copy them to AI.
  <!-- AMO takes 250 characters; Chrome's summary is 132. This one fits both. -->
- Subtitle: TODO a 30 character App Store subtitle
  <!-- App Store subtitle, 30 characters at most. Without it the Safari push
  leaves the field empty. -->
- Description:

  MagicSync is a research panel for public social profiles. Open an X,
  Instagram, Facebook or LinkedIn profile and MagicSync captures the posts the
  page has already loaded, ranks them by an organic outlier score, and shows
  which posts beat the account's normal engagement. Paid or boosted posts are
  marked separately, so organic winners are not mixed with promoted reach.

  Sort and filter by date range, post type or keyword; compare views, likes,
  replies, reposts and bookmarks; and export what you find. Copy AI turns the
  top posts into a ready-to-paste markdown brief, while CSV and JSON exports
  feed your own spreadsheet or pipeline.

  It works without an account. Your social login stays in the browser:
  MagicSync reads the profile and post data the page has already loaded and
  never asks for your password. Public scans can join a shared cache to make
  the next lookup faster; turn that off any time in Settings → Community cache
  → Share public scans.

- Category: Social & Communication (Chrome Web Store, Firefox Add-ons, Edge Add-ons)
  <!-- AMO has no Productivity category. Social & Communication is the
  closest fit and is also available on Chrome and Edge. -->
- Language: en
- License: MIT
- Support email: MagicSync@leamsigc.com
- Support website: https://magicsync.dev/contact
- Homepage: https://magicsync.dev
- Search terms: X analytics, Twitter analytics, Instagram analytics, Facebook analytics, LinkedIn analytics, outlier score, social media research
  <!-- Comma list. Edge takes at most 7 terms and 21 words in all, and Safari
  keywords are 100 characters in all. -->
- Screenshots:
  1. TODO screenshots/01.png
  <!-- AMO does not require screenshots during version submission; add one or
  more on the listing (1280x800 PNG recommended) before or after approval.
  Chrome takes 1280x800 or 640x400, Edge 1280x800 or 640x480, the App Store
  exactly 1280x800, 1440x900, 2560x1600 or 2880x1800 in RGB without alpha. -->

## Privacy and data use

- Privacy policy URL: https://github.com/leamsigc/magicsync-browser-addon/blob/main/PRIVACY.md
  <!-- The repo page is public and describes the extension. The site's
  /privacy-policy is a generic scheduling-platform policy and does not cover
  the extension yet; publish PRIVACY.md there and swap this URL when it does. -->
- Data collected: Public profile data (handle, display name, bio, location text, follower and following counts, post count, avatar URL, verified flag) and public posts (text, timestamp, view/like/repost/reply/bookmark/quote counts, reply/quote/promotion flags) from X, Instagram, Facebook and LinkedIn, plus the handles of profiles the user opens. No passwords, cookies, DMs, protected posts, device location or payment data.
  <!-- Every kind of data the extension collects, stores or sends, or none.
  Chrome, Edge and Apple each ask it again on their dashboards. -->
- Firefox data collection: browsingActivity, websiteContent (required)
  <!-- Mirrors browser_specific_settings.gecko.data_collection_permissions
  in src/manifest.json. AMO reads the manifest, so the two must agree. -->

Per store answer sheets, filled from the two lines above:

- Chrome Web Store: the data-usage checkboxes and the three certifications
  on the Privacy practices tab, answered by hand on the developer dashboard.
  The closest answers are "Website content" and "Browsing activity".
- Firefox Add-ons: the manifest's data_collection_permissions is the
  declaration, and AMO reads it from the package. Check "This add-on has a
  privacy policy" and provide the URL above.
- Edge Add-ons: the nine data categories and the three certifications on the
  Privacy page, typed once on Partner Center.
- App Store: App Privacy, "Data Not Collected" when the line above says
  none, answered by hand in App Store Connect.

## Chrome Web Store

### Single purpose

Ranks public social profile posts by organic outlier score and exports the
selected posts to AI, CSV or JSON.

### Permissions justification

<!-- One bullet per permission, host permission and content script match
the manifest requests, as the Chrome dashboard and the Edge Privacy page
ask them. -->

- storage: Stores the panel settings and the user's Base URL in the browser.
- Host permission https://magicsync.dev/*: Default server for the shared
  profile cache and public scan uploads.
- Host permission <all_urls>: The Base URL is user-configurable so a
  self-hosted MagicSync server can be used instead of magicsync.dev. The
  extension never reads pages outside the sites listed below; the broad host
  permission exists for the background requests to that configurable URL.
- Content script matches on x.com, twitter.com, pro.x.com, pro.twitter.com,
  instagram.com, facebook.com and linkedin.com: Reads the profile and timeline
  responses those pages already load, so the panel can rank and export public
  posts. The content script does not run on other sites.

Remote code: none. Every script ships inside the package, which is the
answer to the remote code question on Chrome and Edge.

### Test instructions

1. Load the package and open `https://x.com`, then visit any public profile.
2. Click **Outliers** in the profile header (or the floating MagicSync
   button). The panel lists that profile's public posts ranked by organic
   outlier score.
3. Change the date range, search, and column sort; click **Copy AI** for the
   markdown export, or use the CSV/JSON export buttons.
4. Repeat on a public Instagram profile (scroll so posts load), a public
   Facebook profile's Reels tab, and a LinkedIn profile's activity tab.
5. No credentials are required. Public profiles work without signing in.

## Firefox Add-ons

### AMO submission fields

- Name: magicsyncdotdev
- Add-on URL: keep the URL AMO assigned to the existing listing.
- Summary: Rank any public X, Instagram, Facebook or LinkedIn profile's top
  organic posts and copy them to AI.
- Description: the three paragraphs in Listing above.
- Firefox categories: Social & Communication (one is enough; AMO allows two).
- Firefox for Android categories: none. The panel targets desktop Firefox.
- Support email: MagicSync@leamsigc.com
- Support website: https://magicsync.dev/contact
- License: MIT License
- This add-on has a privacy policy: yes,
  https://github.com/leamsigc/magicsync-browser-addon/blob/main/PRIVACY.md
- This add-on is experimental: no
- This add-on requires payment, non-free services or hardware: no
- Compatible platforms: Firefox desktop (Windows, macOS, Linux). Not Android.
- Source code submission: yes, because the package is bundled/minified. Upload
  `magicsync-source-1.2.6.zip` from the v1.2.6 release (also attached to the
  rolling `latest` release).
- Notes for reviewers: below.
- Release notes: below.

### Reviewer notes

MagicSync is a research panel for public social profiles. No account or test
credentials are required: every feature works on public profiles without
signing in.

How to test:

1. Install the uploaded package in Firefox.
2. Open https://x.com and visit any public profile, for example
   https://x.com/mozilla.
3. Click the "Outliers" button in the profile header, or the floating
   MagicSync button.
4. The panel lists that profile's public posts ranked by organic outlier
   score. Try the date filter, search and column sorting.
5. Click "Copy AI" to copy a markdown export, or use the CSV/JSON export
   buttons.
6. Repeat on a public Instagram profile (open the profile and scroll so posts
   load), a public Facebook profile's Reels tab, and a LinkedIn profile's
   activity tab. The panel fills from data the page has already loaded.
7. Open Settings -> Community cache and turn off "Share public scans". New
   scans should no longer be uploaded.

Data handling:

- The extension reads profile and post data that the page has already loaded,
  only on X, Instagram, Facebook and LinkedIn.
- To open a profile faster, it requests a cached copy from
  https://magicsync.dev/api/v1/profile/<handle>?platform=<platform>. This
  request includes the profile handle and platform.
- When "Share public scans" is on (the default), it uploads the public profile
  and up to 1,000 public posts to https://magicsync.dev/api/v1/ingest.
- Requests to MagicSync use credentials: "omit". Social site cookies are never
  sent to MagicSync.
- To fetch a full X timeline, the extension uses the page's existing X session
  (the ct0 cookie) for requests to x.com only. Those requests go to X, not to
  MagicSync.
- The Base URL is user-configurable. A self-hosted server receives the same
  requests instead of magicsync.dev.
- Protected profiles are skipped. There are no analytics, telemetry, ads or
  remote code, and no DMs, passwords or payment data.
- The manifest declares browsingActivity and websiteContent for the profile
  lookup and the public scan upload. The privacy policy is
  https://github.com/leamsigc/magicsync-browser-addon/blob/main/PRIVACY.md.

Permissions:

- storage: panel settings and the Base URL.
- https://magicsync.dev/*: the default profile-cache and ingest API.
- <all_urls>: the Base URL can point at a self-hosted MagicSync server. The
  content scripts themselves only match the social sites listed in the
  manifest.
- The content scripts run on those social sites to capture the profile and
  timeline responses the page already loads.

Build and source code:

- The uploaded package is built from the source archive attached to the
  v1.2.6 GitHub release:
  https://github.com/leamsigc/magicsync-browser-addon/releases/download/v1.2.6/magicsync-source-1.2.6.zip
  (the same file is attached to the rolling "latest" release).
- Build with Node 22.x and pnpm 10.15.0:
  pnpm install --frozen-lockfile
  pnpm build:firefox
- The upload is dist/firefox. The source archive contains src/, scripts/,
  package.json, pnpm-lock.yaml and the custom vue-sfc-loader.cjs used by the
  Vue SFC loader. No build step is hidden.

Validator warning:

- AMO reports UNSAFE_VAR_ASSIGNMENT for v-html in
  src/content/components/TweetCard.vue. The markup is built only by
  parseTweetText in src/content/lib/format.ts: all post text and entity labels
  are escaped with escapeHtml, and anchor tags are inserted only for URLs that
  pass isWebUrl and are escaped as well. No unescaped page content reaches
  v-html.

Contact: MagicSync@leamsigc.com

### Release notes

First AMO release. MagicSync ranks public X, Instagram, Facebook and LinkedIn
posts by organic outlier score and exports them to AI, CSV or JSON. This build
declares the public profile and post data used by the optional community cache
in Firefox's install prompt. Sharing can be turned off in Settings -> Community
cache -> Share public scans.

## Edge Add-ons

The package may hold no compressed file: Partner Center refuses any .gz,
.zip or other archive inside it, so vendor such assets uncompressed. Logo,
promo tiles, screenshots, properties and privacy answers are typed once on
Partner Center, because the Publish API takes only packages.

### Certification notes

The Firefox reviewer notes above apply: no credentials are required, and the
test starts on a public X profile. Repeat on Instagram, Facebook Reels and
LinkedIn if needed. The extension reads only the data those pages already
load; the data handling and source-build details are the same.

### Dashboard checklist

What the Publish API cannot set, typed once on Partner Center:

- Store logo, 300x300 PNG.
- Promo tiles, 440x280 and 1400x560, shown on the store page.
- Properties page: the answers on personal information and mature content.
- Privacy page: the nine data categories and three certifications, the same
  answers as the Privacy and data use section.
- Optional YouTube URL.

## Safari (Mac App Store)

Safari is not built by this repo: it requires macOS/Xcode and cannot be
installed from a ZIP. The fields below stay here for a future Safari package.

- Bundle identifier: TODO com.example.my-extension
  <!-- Reverse DNS, permanent once the first build reaches App Store
  Connect. -->
- Review contact name: TODO
- Review contact email: TODO
- Review contact phone: TODO

### Reviewer notes

TODO how to turn the extension on: open Safari, choose Safari, Settings,
Extensions, tick the extension, then allow it on the sites it needs. Add
test credentials when sign-in is required.

### Release notes

TODO what's new in this version, in the user's words. Required from the
second version on.

### Age rating

Apple's questionnaire is answered in full on every push. None applies unless
a line below says otherwise.

- Violence, mature or suggestive themes, profanity, horror, medical or drug
  references, gambling, contests: none
- Parental controls, age assurance: none
- Unrestricted web access: none
- User generated content, social media, messaging: none
- Advertising: none
- Loot boxes or similar in-app purchases: none

App Privacy, and today the age rating and the availability in all 175
territories as well, are confirmed by hand in App Store Connect. Run the
converted app locally with `pnpm exec extension build --browser safari --bundle-id
<id> --development-team <TEAM>`: an ad-hoc build without a team stops
answering after Safari relaunches.

## Version history

One line per version and store attempt with its outcome, newest first.

- 1.2.6 (2026-12-04): Corrected the Firefox data-collection declaration to
  browsingActivity + websiteContent, added PRIVACY.md and the MIT LICENSE, and
  attached an AMO source archive to the release. AMO resubmission pending.
- 1.2.5: GitHub rolling release with 12 browser packages and SHA256SUMS.txt;
  AMO listing started.
- 1.0.1 (tag `1.0.1.-instagram`): Instagram support.
- 1.0.0 (tag `1.0.0-twitter`): initial Vue 3 rewrite.
