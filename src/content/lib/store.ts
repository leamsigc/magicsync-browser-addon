import {computed, reactive, ref} from 'vue'
import {BASE_URL_STORAGE_KEY, DEFAULT_BASE_URL, normalizeBaseUrl} from '../../lib/base-url'
import type {AppProps} from './types'

const PROPS_KEY = '__MS_VISION__PROPS'
const COPIED_EVENT = 'ms-copied'

export const DEFAULT_APP_PROPS: AppProps = {
  isHideSidebar: true,
  isAutoResize: true,
  hideChatbox: true,
  period: -1,
  visible: false,
  sort: 'outlier_score',
  desc: true,
  shareCommunityCache: true,
  baseUrl: DEFAULT_BASE_URL,
}

function readProps(): AppProps {
  try {
    return {...DEFAULT_APP_PROPS, ...JSON.parse(localStorage.getItem(PROPS_KEY) || '{}')}
  } catch {
    return {...DEFAULT_APP_PROPS}
  }
}

export const appProps = reactive<AppProps>(readProps())

export function getAppProps(): AppProps {
  return {...appProps}
}

export function updateAppProps(patch: Partial<AppProps>): void {
  Object.assign(appProps, patch)
  try {
    localStorage.setItem(PROPS_KEY, JSON.stringify({...appProps}))
  } catch { /* ignore */ }
  // Mirror the base URL to extension storage so the background worker uses it too.
  if (patch.baseUrl !== undefined && typeof chrome !== 'undefined' && chrome.storage?.local) {
    try {
      chrome.storage.local.set({[BASE_URL_STORAGE_KEY]: normalizeBaseUrl(patch.baseUrl)})
    } catch { /* ignore */ }
  }
}

export function getBaseUrl(): string {
  return normalizeBaseUrl(appProps.baseUrl)
}

window.addEventListener(COPIED_EVENT, () => {
  updateAppProps({aiCopyCount: (appProps.aiCopyCount || 0) + 1})
})

export type AppSize = 'sm' | 'md' | 'lg' | 'xl'

export function currentAppSize(): AppSize {
  const width = window.innerWidth
  return width < 1107 ? 'sm' : width < 1295 ? 'md' : width < 1405 ? 'lg' : 'xl'
}

export const appSize = ref<AppSize>(currentAppSize())

window.addEventListener('resize', () => {
  const next = currentAppSize()
  if (next !== appSize.value) {
    appSize.value = next
    if (next === 'sm' && visible.value) setVisible(false)
  }
})

// Always start collapsed. Data capture/loading is gated on the user opening
// the panel, so idle page visits do no parsing, storage writes or API calls.
export const visible = ref(false)

export function setVisible(next: boolean): void {
  visible.value = next
  updateAppProps({visible: next})
}

export const currentView = ref<'tweets' | 'settings'>(appProps.currentPath === '/settings' ? 'settings' : 'tweets')

export {COPIED_EVENT}

export function getFetchLimit(limit?: {remain?: string; reset?: string}, options?: {minRemain?: number}): {expired: number; limitReached: boolean} {
  const minimum = options?.minRemain ?? 10
  const minutes = limit?.reset ? (1000 * parseInt(String(limit.reset)) - Date.now()) / 1000 / 60 : 0
  return {
    expired: minutes,
    limitReached: !!(limit && Number(limit.remain) < minimum && minutes > 0),
  }
}
