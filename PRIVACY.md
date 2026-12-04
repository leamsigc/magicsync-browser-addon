# MagicSync Browser Extension Privacy Policy

Last updated: December 4, 2026

This policy covers the MagicSync browser extension (the "extension"). It does
not cover the MagicSync website or the separate MagicSync social media
scheduling service.

## In short

- The extension reads public profile and post data that X, Instagram, Facebook
  or LinkedIn have already loaded in the page you are viewing.
- It stores that data in your browser. If **Share public scans** is on, it also
  sends the public profile and public posts to the MagicSync community cache at
  `magicsync.dev`.
- It never asks for your social media password, does not upload your private
  messages or protected posts, and does not send your social site cookies to
  MagicSync.
- You can stop uploads at any time in **Settings → Community cache → Share
  public scans**.

## What the extension reads

On the supported social sites, the extension reads the profile and post data
that the site has already loaded: the profile handle, display name, bio,
location text, follower and following counts, post count, avatar URL, verified
flag, post text, post timestamps, view/like/repost/reply/bookmark/quote counts,
and reply/quote/promotion flags.

It does this only on `x.com`, `twitter.com`, `pro.x.com`,
`pro.twitter.com`, `instagram.com`, `facebook.com` and `linkedin.com`
(including their `www.` and `m.` variants). It does not read other websites.

To fetch a full timeline, the extension can use your existing X session to
request X's own API. Those requests go to X, not to MagicSync. The extension
reads X's CSRF cookie (`ct0`) and guest token only to sign those requests; they
are never sent to MagicSync.

## What stays in your browser

- Your settings (theme, layout, date range, Base URL and sharing choice) are
  stored in the browser.
- Captured profiles and posts are cached in the browser's IndexedDB for the
  social site you are browsing, so the panel opens faster and keeps working
  between visits.
- X signing material and the guest token cache are stored in the page's local
  storage.

Removing the extension or clearing the site's storage removes this local data.

## What is sent to MagicSync

The extension uses a configurable **Base URL**, which defaults to
`https://magicsync.dev`.

1. **Cache lookup.** When you open the panel on a public profile, the extension
   asks the Base URL whether a cached copy exists. This request includes the
   profile handle and the platform. It is sent even when sharing is off.
2. **Public scan upload.** When **Share public scans** is on (the default), the
   extension uploads the public profile fields and up to 1,000 public posts
   listed above. It may also send IDs of posts that disappeared since the last
   scan and the date range that was synced, so the cache can stay accurate.
3. **Profile links.** The extension builds profile links from the Base URL.

Uploads are skipped for profiles marked as protected. Requests are made with
credentials omitted, so MagicSync does not receive your social site cookies.
If you change the Base URL in Settings, the cache lookup and scan upload go to
the server you configured instead of `magicsync.dev`.

Like any HTTP request, the server receives your IP address and standard
request headers such as your browser and operating system. The default Base
URL uses HTTPS.

MagicSync does not receive your social media password, your private messages,
your protected posts, your device location, or payment information.

## How the data is used

- To provide the shared community cache, so the next person who opens the same
  public profile can see results without spending their own rate limit.
- To return cached profiles and posts to the extension.
- To operate, secure and debug the service.

MagicSync does not sell this data and does not use it for advertising.

## Retention and deletion

Local browser data stays until you clear it or remove the extension. Public
scan data in the community cache stays on the MagicSync server until it is
replaced by a newer scan or removed. To ask us to remove a profile's cached
data, email **MagicSync@leamsigc.com** with the profile URL.

## Security

Data is sent over HTTPS to the default server. No method of transmission or
storage is completely secure, so we cannot promise absolute security.

## Children

The extension is not directed to children under 13, and we do not knowingly
collect data from children.

## Changes

We may update this policy when the extension's data handling changes. The date
at the top of this page shows the latest revision.

## Contact

MagicSync
Email: **MagicSync@leamsigc.com**
Support: https://magicsync.dev/contact
