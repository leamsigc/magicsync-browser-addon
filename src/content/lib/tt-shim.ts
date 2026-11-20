/**
 * Vue calls `trustedTypes.createPolicy("vue", …)` at module load. LinkedIn's
 * CSP `trusted-types` directive does not permit that policy name, so the call
 * throws a browser-level CSP error on every page load. Vue already falls back
 * to plain strings when the policy is unavailable, so make `createPolicy`
 * return null for just that name and let Vue take its normal fallback path.
 *
 * This module must be imported before Vue so the override runs first.
 */
try {
  const tt = (window as any).trustedTypes
  if (tt && typeof tt.createPolicy === 'function') {
    const native = tt.createPolicy.bind(tt)
    tt.createPolicy = (name: string, options: any) =>
      name === 'vue' ? null : native(name, options)
  }
} catch {
  /* ignore */
}

export {}
