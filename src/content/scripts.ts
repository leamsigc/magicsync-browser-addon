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
    if (raw.startsWith(prefix)) return decodeURIComponent(raw.slice(prefix.length))
    if (raw.startsWith('data:text/css,')) return decodeURIComponent(raw.slice('data:text/css,'.length))
    return ''
  } catch {
    return ''
  }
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

  // Firefox does not support MV3's `world: MAIN`, so the manifest-declared
  // listener is sandboxed there. Injecting it as a page script (the original
  // extension's approach) installs it in the real page world on every browser.
  // The listener's own install guard makes the duplicate Chromium injection a no-op.
  const listenerScript = document.createElement('script')
  listenerScript.src = chrome.runtime.getURL('listener.js')
  ;(document.head || document.documentElement).appendChild(listenerScript)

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
    listenerScript.remove()
    destroyProfileButtons()
    app.unmount()
    host.remove()
  }
}
