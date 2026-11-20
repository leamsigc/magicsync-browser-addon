import {BASE_URL_STORAGE_KEY, DEFAULT_BASE_URL, normalizeBaseUrl} from "./lib/base-url";

"use strict";

(() => {
  let API = DEFAULT_BASE_URL;

  // Keep the API base URL in sync with the configurable setting in the content script.
  try {
    if (chrome.storage?.local) {
      chrome.storage.local.get(BASE_URL_STORAGE_KEY, (result) => {
        API = normalizeBaseUrl(result?.[BASE_URL_STORAGE_KEY]);
      });
      chrome.storage.onChanged?.addListener((changes, area) => {
        if (area === "local" && changes[BASE_URL_STORAGE_KEY]) {
          API = normalizeBaseUrl(changes[BASE_URL_STORAGE_KEY].newValue);
        }
      });
    }
  } catch {}

  // Module-level stores: one caches profile lookups, the other stages scans
  // until its debounce timer flushes them to the ingest endpoint.
  const profileCache = new Map<string, CacheEntry>();
  const scanStore = new Map<string, ScanEntry>();

  interface Tweet {
    id?: string | number;
    views?: number;
    [key: string]: unknown;
  }

  interface Profile {
    screen_name?: string;
    [key: string]: unknown;
  }

  interface ProfileResult {
    profile: Profile | null;
    tweets: Tweet[];
  }

  interface CacheEntry {
    ts: number;
    data: ProfileResult;
  }

  interface SyncedRange {
    from_ms: number;
    to_ms: number;
    includes_replies?: boolean;
  }

  interface ScanEntry {
    platform: string;
    profile: Profile;
    tweets: Tweet[];
    deletedIds: Set<string | number>;
    syncedRange?: SyncedRange;
    timer?: ReturnType<typeof setTimeout>;
  }

  interface PublishPayload {
    platform?: string;
    profile?: Profile;
    tweets?: Tweet[];
    deleted_ids?: unknown;
    synced_range?: SyncedRange;
  }

  interface ExtensionMessage {
    type?: string;
    screenName?: string;
    platform?: string;
    payload?: PublishPayload;
  }

  chrome.runtime.onMessage.addListener(
    (message: ExtensionMessage, _sender, sendResponse) => {
      if (!message || typeof message != "object") return false;

      if (message.type === "ms:get-profile" && typeof message.screenName == "string") {
        getProfile(message.screenName, message.platform)
          .then((result) => sendResponse(result))
          .catch(() => sendResponse({profile: null, tweets: []}));
        return true;
      }

      if (message.type === "ms:publish-scan" && message.payload) {
        publishScan(message.payload);
        sendResponse({ok: true});
      }

      return false;
    }
  );

  function validHandle(platform: string, name: string): boolean {
    if (platform === "linkedin") return /^[A-Za-z0-9-]{1,100}$/.test(name);
    if (platform === "instagram") return /^[A-Za-z0-9._]{1,30}$/.test(name);
    return /^[A-Za-z0-9_]{1,15}$/.test(name);
  }

  async function getProfile(screenName: string, platform = "x"): Promise<ProfileResult> {
    let name = screenName.replace(/^@/, "").trim();
    const handleOk = validHandle(platform, name);
    if (!handleOk) return {profile: null, tweets: []};

    let key = `${platform}:${name.toLowerCase()}`;
    let cached = profileCache.get(key);
    if (cached && Date.now() - cached.ts < 3e5) return cached.data;

    try {
      let response = await fetch(`${API}/api/v1/profile/${encodeURIComponent(name)}?platform=${encodeURIComponent(platform)}`, {
        credentials: "omit",
        headers: {
          "x-ms-client": "extension"
        },
        signal: AbortSignal.timeout(5e3)
      });
      if (!response.ok) return {profile: null, tweets: []};

      let body = (await response.json()) as {profile?: Profile; tweets?: Tweet[]};
      let result: ProfileResult = {
        profile: body.profile || null,
        tweets: Array.isArray(body.tweets) ? body.tweets : []
      };
      profileCache.set(key, {ts: Date.now(), data: result});
      return result;
    } catch {
      return {profile: null, tweets: []};
    }
  }

  function publishScan(payload: PublishPayload): void {
    let name = payload?.profile?.screen_name?.replace(/^@/, "").trim() || "";
    const platform = payload?.platform || "x";
    const handleOk = validHandle(platform, name);
    if (!handleOk || !Array.isArray(payload.tweets)) return;

    let key = `${platform}:${name.toLowerCase()}`;
    let entry = scanStore.get(key);
    if (entry) {
      entry.profile = payload.profile!;
    } else {
      entry = {
        platform,
        profile: payload.profile!,
        tweets: [],
        deletedIds: new Set()
      };
      scanStore.set(key, entry);
    }

    let tweets = payload.tweets
      .filter((n) => !!n?.id)
      .sort((n, m) => platform === "x"
        ? (Number(m.views) || 0) - (Number(n.views) || 0)
        : (Number(m.likes) || 0) - (Number(n.likes) || 0))
      .slice(0, 1e3);
    entry.tweets = tweets;

    let currentIds = new Set(tweets.map((n) => n.id));
    for (let id of Array.from(entry.deletedIds)) {
      if (currentIds.has(id)) entry.deletedIds.delete(id);
    }

    if (Array.isArray(payload.deleted_ids)) {
      for (let id of payload.deleted_ids as unknown[]) {
        if (
          typeof id == "string" &&
          /^\d{10,25}$/.test(id) &&
          !currentIds.has(id) &&
          entry.deletedIds.size < 1e3
        ) {
          entry.deletedIds.add(id);
        }
      }
    }

    if (
      payload.synced_range &&
      typeof payload.synced_range.from_ms == "number" &&
      typeof payload.synced_range.to_ms == "number" &&
      payload.synced_range.to_ms > payload.synced_range.from_ms
    ) {
      let range = payload.synced_range;
      if (entry.syncedRange) {
        entry.syncedRange = {
          from_ms: Math.min(entry.syncedRange.from_ms, range.from_ms),
          to_ms: Math.max(entry.syncedRange.to_ms, range.to_ms),
          includes_replies: !!entry.syncedRange.includes_replies && !!range.includes_replies
        };
      } else {
        entry.syncedRange = {...range};
      }
    }

    profileCache.set(key, {
      ts: Date.now(),
      data: {
        profile: entry.profile,
        tweets
      }
    });

    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      flush(key);
    }, 2500);
  }

  async function flush(key: string): Promise<void> {
    let entry = scanStore.get(key);
    if (!entry) return;

    scanStore.delete(key);

    let tweets = entry.tweets;
    let deletedIds = Array.from(entry.deletedIds);
    if (!(!tweets.length && !deletedIds.length)) {
      try {
        await fetch(`${API}/api/v1/ingest`, {
          method: "POST",
          credentials: "omit",
          headers: {
            "content-type": "application/json"
          },
          body: JSON.stringify({
            platform: entry.platform,
            profile: entry.profile,
            tweets,
            ...(deletedIds.length ? {deleted_ids: deletedIds} : {}),
            ...(entry.syncedRange ? {synced_range: entry.syncedRange} : {})
          })
        });
      } catch {}
    }
  }
})();
