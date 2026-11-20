"use strict";

(() => {
  var xPattern = /\/graphql\/([^/?#]+)\/(UserByScreenName|UserByRestId|UsersByRestIds|UsersByScreenNames|ProfileSpotlightsQuery|UserOriginalsTimeline|UserTweets|UserTweetsAndReplies|UserRepliesTimeline|UserHighlightsTweets|UserMedia|UserPhotoTimeline|UserVideoTimeline|UserArticlesTweets)(?:[/?#]|$)/;
  var igGraphql = /instagram\.com\/(api\/graphql|graphql\/query)(?:[/?#]|$)/;
  var liActivity = /linkedin\.com\/flagship-web\/in\/([^/?#]+)\/recent-activity(?:\/|$)/;
  function xVars(t) {
    try {
      let i = new URL(t, location.origin).searchParams.get("variables");
      if (!i) return {};
      let s = JSON.parse(i);
      return {
        userId: typeof s.userId == "string" ? s.userId : void 0,
        requestCursor: typeof s.cursor == "string" ? s.cursor : void 0
      };
    } catch {
      return {};
    }
  }
  function headerValue(n, key) {
    if (!n) return void 0;
    try {
      if (typeof n.get == "function") return n.get(key) || void 0;
      if (Array.isArray(n)) {
        let hit = n.find(e => String(e[0]).toLowerCase() == key.toLowerCase());
        return hit ? hit[1] : void 0;
      }
      if (typeof n == "object") {
        for (let k of Object.keys(n)) if (k.toLowerCase() == key.toLowerCase()) return n[k];
      }
    } catch {}
    return void 0;
  }
  function igVars(t) {
    try {
      let body = String(t || "");
      if (/^%7B|^%5B/.test(body)) body = decodeURIComponent(body);
      let params = new URLSearchParams(body);
      let raw = params.get("variables");
      if (!raw && body.indexOf("variables=") != -1) {
        raw = body.split("variables=")[1].split("&")[0];
        try { raw = decodeURIComponent(raw); } catch {}
      }
      if (!raw) return {};
      let s = JSON.parse(raw);
      let data = s.data || {};
      return {
        requestUsername: typeof s.username == "string" ? s.username : (typeof data.username == "string" ? data.username : void 0),
        requestUserId: typeof s.id == "string" ? s.id : (typeof data.id == "string" ? data.id : void 0),
        requestCursor: typeof s.cursor == "string" ? s.cursor : (typeof data.cursor == "string" ? data.cursor : void 0)
      };
    } catch {
      return {};
    }
  }
  /** Identify a captured request from URL + headers + body. */
  function identify(t, headers, body) {
    try {
      if (t && !/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) {
        t = new URL(t, location.origin).href;
      }
    } catch {}
    try {
      let c = xPattern.exec(t);
      if (c) return {
        platform: "x", op: c[2], queryId: c[1],
        ...xVars(t)
      };
    } catch {}
    try {
      if (igGraphql.test(t)) {
        let op = headerValue(headers, "x-fb-friendly-name");
        if (!op && body) {
          try {
            let b = decodeURIComponent(String(body));
            let m = b.match(/fb_api_req_friendly_name=([^&]+)/);
            if (m) op = m[1];
          } catch {}
        }
        return {
          platform: "instagram",
          op: op || "InstagramGraphql",
          queryId: void 0,
          ...igVars(body)
        };
      }
    } catch {}
    try {
      let m = liActivity.exec(t);
      if (m) return {
        platform: "linkedin",
        op: "LinkedInActivity",
        queryId: void 0,
        requestUsername: decodeURIComponent(m[1])
      };
    } catch {}
    return null;
  }
  if (!window.__msListenerInstalled) {
    window.__msListenerInstalled = !0;
    let t = [], i = !1, s = e => {
      i || (t.length >= 30 && t.shift(), t.push(e));
      try {
        window.postMessage(e, location.origin);
      } catch {}
    };
    try {
      let e = XMLHttpRequest.prototype.open, n = XMLHttpRequest.prototype.send, setHeader = XMLHttpRequest.prototype.setRequestHeader;
      XMLHttpRequest.prototype.setRequestHeader = function(k, v) {
        try { (this.__msHeaders ||= {})[String(k)] = v; } catch {}
        return setHeader.apply(this, arguments);
      };
      XMLHttpRequest.prototype.open = function(r, o, ..._) {
        try {
          let c = typeof o == "string" ? o : String(o || "");
          this.__msUrl = c;
          let info = identify(c, this.__msHeaders, void 0);
          this.__msInfo = info;
          this.__msSent = !1;
        } catch {
          this.__msInfo = null;
        }
        return e.apply(this, [ r, o, ..._ ]);
      }, XMLHttpRequest.prototype.send = function(r) {
        let info = identify(String(this.__msUrl || this.responseURL || ""), this.__msHeaders, r) || this.__msInfo;
        if (info) {
          let d = () => {
            if (!(this.readyState !== 4 || this.__msSent)) {
              this.__msSent = !0;
              try {
                let l = w(this), u = "";
                this.status >= 200 && this.status < 300 && (!this.responseType || this.responseType === "text" ? u = this.responseText || "" : this.responseType === "json" && this.response && (u = JSON.stringify(this.response))), 
                (u || l || this.status === 429) && s({
                  caller: "__x_gql__",
                  platform: info.platform,
                  op: info.op,
                  queryId: info.queryId,
                  text: u,
                  userId: info.userId || info.requestUserId,
                  requestUsername: info.requestUsername,
                  requestCursor: info.requestCursor,
                  limit: this.status === 429 && !l?.remain ? {
                    remain: "0",
                    reset: String(Math.floor(Date.now() / 1e3) + 300)
                  } : l
                });
              } catch {}
            }
          };
          this.addEventListener("load", d), this.addEventListener("readystatechange", d);
        }
        return n.call(this, r);
      };
    } catch {}
    // Some pages (notably LinkedIn, together with other injected scripts)
    // reassign window.fetch after we patch it at document_start. Re-install on
    // a short interval so capture keeps working for the whole page lifetime.
    let patchFetch = () => {
      try {
        let e = window.fetch;
        if (typeof e != "function" || e.__msFetchPatched) return;
        let wrapper = function(n, r) {
          let o = e.call(this, n, r);
          try {
            let url = typeof n == "string" ? n : n instanceof URL ? n.href : n?.url || "";
            let headers = r?.headers || (n && typeof n == "object" ? n.headers : void 0);
            let info = identify(url, headers, r?.body);
            if (info) {
              o.then(u => {
                let f = R(u.headers);
                if (u.ok) return u.clone().text().then(h => {
                  h && s({
                    caller: "__x_gql__",
                    platform: info.platform,
                    op: info.op,
                    queryId: info.queryId,
                    text: h,
                    limit: f,
                    userId: info.userId || info.requestUserId,
                    requestUsername: info.requestUsername,
                    requestCursor: info.requestCursor
                  });
                });
                (u.status === 429 || f) && s({
                  caller: "__x_gql__",
                  platform: info.platform,
                  op: info.op,
                  queryId: info.queryId,
                  text: "",
                  userId: info.userId || info.requestUserId,
                  requestUsername: info.requestUsername,
                  requestCursor: info.requestCursor,
                  limit: u.status === 429 && !f?.remain ? {
                    remain: "0",
                    reset: String(Math.floor(Date.now() / 1e3) + 300)
                  } : f
                });
              }).catch(() => {});
            }
          } catch {}
          return o;
        };
        wrapper.__msFetchPatched = true;
        window.fetch = wrapper;
      } catch {}
    };
    patchFetch();
    setTimeout(patchFetch, 100);
    setTimeout(patchFetch, 800);
    setInterval(patchFetch, 2000);
    window.addEventListener("message", ({data: e, origin: n}) => {
      if (n === location.origin && typeof e == "object" && e?.caller === "__x__" && e.type === "drain_gql") {
        for (i = !0; t.length > 0; ) {
          window.postMessage(t.shift(), location.origin);
        }
      }
    }, !1);
  }
  function w(t) {
    try {
      let i = t.getResponseHeader("x-rate-limit-limit") || void 0, s = t.getResponseHeader("x-rate-limit-remaining") || void 0, e = t.getResponseHeader("x-rate-limit-reset") || void 0;
      return !i && !s && !e ? void 0 : {
        total: i,
        remain: s,
        reset: e
      };
    } catch {
      return;
    }
  }
  function R(t) {
    try {
      let i = t.get("x-rate-limit-limit") || void 0, s = t.get("x-rate-limit-remaining") || void 0, e = t.get("x-rate-limit-reset") || void 0;
      return !i && !s && !e ? void 0 : {
        total: i,
        remain: s,
        reset: e
      };
    } catch {
      return;
    }
  }
})();
