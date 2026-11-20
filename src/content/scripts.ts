import './lib/tt-shim'
import {createApp} from 'vue'
import ContentApp from './ContentApp.vue'
import cssUrl from '../styles.css'
import {installGqlListener, installBodyTweaks, OPEN_PANEL_EVENT} from './lib/scan'
import {installProfileButtons, destroyProfileButtons} from './components/profileButton'

const HOST_ID = '__ms_root__'
const STYLE_ID = '__ms_styles__'

function styleText(): string {
  try {
    const raw = String(cssUrl)
    const prefix = 'data:text/css;charset=utf-8,'
    let css = ''
    if (raw.startsWith(prefix)) css = decodeURIComponent(raw.slice(prefix.length))
    else if (raw.startsWith('data:text/css,')) css = decodeURIComponent(raw.slice('data:text/css,'.length))
    return scopeStyles(css)
  } catch {
    return ''
  }
}

const STYLE_SCOPES = [
  `#${HOST_ID}`,
  '.__ms_profile_btn__',
  // Reka UI teleports dropdowns/popups/toasts to <body>; include their roots so
  // the scoped preflight still styles portaled content.
  '[data-reka-menu-content]',
  '[data-reka-popper-content-wrapper]',
  '[data-reka-toast-viewport]',
  '[data-reka-toast]',
]
const ROOT_SELECTOR = STYLE_SCOPES.join(',')

/** Split a selector list on top-level commas (ignoring commas inside :is()/[]). */
function splitSelectors(value: string): string[] {
  const out: string[] = []
  let depth = 0
  let last = 0
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]
    if (ch === '(' || ch === '[') depth += 1
    else if (ch === ')' || ch === ']') depth -= 1
    else if (ch === ',' && depth === 0) { out.push(value.slice(last, i)); last = i + 1 }
  }
  out.push(value.slice(last))
  return out
}

/** Prefix each selector so it only matches inside the extension's own UI. */
function scopeSelectorList(value: string): string {
  const parts = splitSelectors(value.replace(/\/\*[\s\S]*?\*\//g, ''))
    .map((part) => part.trim())
    .filter(Boolean)
  const scoped = parts.map((part) => {
    if (part === 'html' || part === ':host' || part === 'body') return ROOT_SELECTOR
    return STYLE_SCOPES.map((scope) => `${scope} ${part}`).join(',')
  })
  return Array.from(new Set(scoped)).join(',')
}

/** Recursively scope the selectors in a CSS block, preserving nested at-rules. */
function scopeCssBlock(input: string): string {
  let out = ''
  let pos = 0
  while (pos < input.length) {
    const brace = input.indexOf('{', pos)
    if (brace === -1) { out += input.slice(pos); break }
    const prelude = input.slice(pos, brace).trim()
    let depth = 1
    let end = brace + 1
    while (end < input.length && depth > 0) {
      if (input[end] === '{') depth += 1
      else if (input[end] === '}') depth -= 1
      end += 1
    }
    const body = input.slice(brace + 1, end - 1)
    if (prelude.startsWith('@')) out += `${prelude}{${scopeCssBlock(body)}}`
    else if (prelude) out += `${scopeSelectorList(prelude)}{${body}}`
    else out += `{${body}}`
    pos = end
  }
  return out
}

/**
 * Tailwind v4 emits a global preflight (`@layer base` resets html/body/*, h1-h6,
 * a, button, …) and `:root` theme variables. Injected into a content script,
 * those rules leak into the host page and break its layout — very visibly on
 * LinkedIn. Keep every rule, but scope the preflight and theme variables to the
 * extension's own roots so our buttons/table stay styled without touching the
 * host page.
 */
function scopeStyles(css: string): string {
  if (!css) return css
  const marker = '@layer base{'
  const start = css.indexOf(marker)
  if (start !== -1) {
    let depth = 0
    let end = -1
    for (let i = start + marker.length - 1; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1
      else if (css[i] === '}') {
        depth -= 1
        if (depth === 0) { end = i + 1; break }
      }
    }
    if (end !== -1) {
      const block = css.slice(start, end)
      const scoped = '@layer base{' + scopeCssBlock(block.slice(marker.length, -1)) + '}'
      css = css.slice(0, start) + scoped + css.slice(end)
    }
  }
  // Some host pages (notably LinkedIn) set `html { font-size: 10px }`, which
  // shrinks every `rem` in Tailwind's theme (e.g. text-xs .75rem -> 7.5px).
  // Freeze our own styles to the standard 16px root so the panel renders the
  // same on every platform, regardless of the host page's root font size.
  return css.replace(/(-?\d*\.?\d+)rem/g, (_match, value: string) => {
    const px = Math.round(parseFloat(value) * 16 * 100) / 100
    return `${px}px`
  })
}

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = styleText()
  ;(document.head || document.documentElement).appendChild(style)
}

export default function initial() {
  if (window.location.pathname.startsWith('/i/oauth2')) return undefined

  injectStyles()

  const host = document.createElement('div')
  host.id = HOST_ID
  host.className = 'dark'
  host.style.cssText = 'position: relative; z-index: 9999;'
  document.body.appendChild(host)

  const app = createApp(ContentApp)
  app.mount(host)

  // The listener is declared in the manifest with `world: MAIN`, which runs in
  // the page's JS world on both Chromium and Firefox (128+). An inline
  // page-injection fallback was removed: X's CSP blocked it and the extension's
  // own CSP rejected the inline script, producing a console error on every load.

  const stopGql = installGqlListener()
  const stopBody = installBodyTweaks()
  installProfileButtons()

  const onOpenPanel = () => window.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT))
  window.addEventListener('ms:open-panel-request', onOpenPanel)

  const onMessage = (
    message: {type?: string} | undefined,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (answer: {title: string; url: string}) => void,
  ) => {
    if (!message || message.type !== 'ms:get-page-title') return
    sendResponse({title: document.title, url: location.href})
  }
  chrome.runtime.onMessage.addListener(onMessage)

  return () => {
    window.removeEventListener('ms:open-panel-request', onOpenPanel)
    chrome.runtime.onMessage.removeListener(onMessage)
    stopGql()
    stopBody()
    destroyProfileButtons()
    app.unmount()
    host.remove()
  }
}
