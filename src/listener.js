"use strict";

(() => {
  var p = /\/graphql\/([^/?#]+)\/(UserByScreenName|UserByRestId|UsersByRestIds|UsersByScreenNames|ProfileSpotlightsQuery|UserOriginalsTimeline|UserTweets|UserTweetsAndReplies|UserRepliesTimeline|UserHighlightsTweets|UserMedia|UserPhotoTimeline|UserVideoTimeline|UserArticlesTweets)(?:[/?#]|$)/;
  function g(t) {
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
  if (!window.__msListenerInstalled) {
    window.__msListenerInstalled = !0;
    let t = [], i = !1, s = e => {
      i || (t.length >= 30 && t.shift(), t.push(e));
      try {
        window.postMessage(e, location.origin);
      } catch {}
    };
    // NOTE: a `history` getter/setter used to be installed on Object.prototype
    // here to capture X's SPA router. Nothing in this extension ever sends the
    // `push`/`replace` messages that consumed it, and in Firefox the shim threw
    // "Not allowed to define cross-origin object as property" (XrayWrapper)
    // and could recurse when page code touched `history`. It has been removed.
    try {
      let e = XMLHttpRequest.prototype.open, n = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function(r, o, ..._) {
        try {
          let c = typeof o == "string" ? o : String(o || ""), a = p.exec(c);
          this.__msQueryId = a ? a[1] : void 0, this.__msOp = a ? a[2] : void 0;
          let d = a ? g(c) : {};
          this.__msUserId = d.userId, this.__msCursor = d.requestCursor, this.__msSent = !1;
        } catch {
          this.__msOp = void 0;
        }
        return e.apply(this, [ r, o, ..._ ]);
      }, XMLHttpRequest.prototype.send = function(r) {
        let o = this.__msOp, _ = this.__msQueryId, c = this.__msUserId, a = this.__msCursor;
        if (o) {
          let d = () => {
            if (!(this.readyState !== 4 || this.__msSent)) {
              this.__msSent = !0;
              try {
                let l = w(this), u = "";
                this.status >= 200 && this.status < 300 && (!this.responseType || this.responseType === "text" ? u = this.responseText || "" : this.responseType === "json" && this.response && (u = JSON.stringify(this.response))), 
                (u || l || this.status === 429) && s({
                  caller: "__x_gql__",
                  op: o,
                  queryId: _,
                  text: u,
                  userId: c,
                  requestCursor: a,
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
    try {
      let e = window.fetch;
      typeof e == "function" && (window.fetch = function(n, r) {
        let o = e.call(this, n, r);
        try {
          let _ = typeof n == "string" ? n : n instanceof URL ? n.href : n?.url || "", c = p.exec(_);
          if (c) {
            let a = c[1], d = c[2], l = g(_);
            o.then(u => {
              let f = R(u.headers);
              if (u.ok) return u.clone().text().then(h => {
                h && s({
                  caller: "__x_gql__",
                  op: d,
                  queryId: a,
                  text: h,
                  limit: f,
                  userId: l.userId,
                  requestCursor: l.requestCursor
                });
              });
              (u.status === 429 || f) && s({
                caller: "__x_gql__",
                op: d,
                queryId: a,
                text: "",
                userId: l.userId,
                requestCursor: l.requestCursor,
                limit: u.status === 429 && !f?.remain ? {
                  remain: "0",
                  reset: String(Math.floor(Date.now() / 1e3) + 300)
                } : f
              });
            }).catch(() => {});
          }
        } catch {}
        return o;
      });
    } catch {}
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
