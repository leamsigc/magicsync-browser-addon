/** @type {import('extension').FileConfig} */
// Extension.js uses a fresh profile on every run.
// Prefer that default? Remove the profile config below.
const profile = (name) => `./dist/extension-profile-${name}`
const vueLoader = new URL('./vue-sfc-loader.cjs', import.meta.url).pathname

export default {
  browser: {
    chrome: {profile: profile('chrome')},
    chromium: {profile: profile('chromium')},
    edge: {profile: profile('edge')},
    firefox: {profile: profile('firefox')},
    'chromium-based': {profile: profile('chromium-based')},
    'gecko-based': {profile: profile('gecko-based')}
  },
  config: (config) => {
    // Extension.js's vue-loader drops <template> blocks and emits
    // self-referential re-export modules for SFCs imported from .ts files,
    // which throws "too much recursion" at runtime. Use a custom loader that
    // compiles both blocks into one complete module instead.
    config.module.rules.unshift({
      test: /\.vue$/,
      use: [{loader: vueLoader}]
    })
    return config
  }
}
