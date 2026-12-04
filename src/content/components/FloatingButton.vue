<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import AppIcon from './AppIcon.vue'
import MainPanel from './MainPanel.vue'
import {isProtectedPath} from '../lib/format'
import {appProps, visible, setVisible} from '../lib/store'
import {OPEN_PANEL_EVENT, enableCapture} from '../lib/scan'
import {initData} from '../lib/useData'

const mounted = ref(visible.value)
const theme = ref<'dark' | 'dim' | 'light'>('dark')
let stopData: (() => void) | undefined

function detectTheme(): void {
  const stored = appProps.theme
  if (stored && stored !== 'system') {
    theme.value = stored
    return
  }
  const bg = window.getComputedStyle(document.body).backgroundColor
  theme.value = bg === 'rgb(21, 32, 43)' ? 'dim' : bg === 'rgb(255, 255, 255)' ? 'light' : 'dark'
}

function open(): void {
  mounted.value = true
  setVisible(true)
  // Start parsing/capturing only now, so idle visits stay cheap.
  enableCapture()
  if (!stopData) stopData = initData()
}

function collapse(): void {
  mounted.value = false
  setVisible(false)
}

function onOpenEvent(): void { open() }

let observer: MutationObserver | undefined
onMounted(() => {
  detectTheme()
  observer = new MutationObserver(() => detectTheme())
  observer.observe(document.body, {attributes: true, attributeFilter: ['style', 'class']})
  window.addEventListener(OPEN_PANEL_EVENT, onOpenEvent)
  if (visible.value && !isProtectedPath(window.location.pathname)) open()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener(OPEN_PANEL_EVENT, onOpenEvent)
  stopData?.()
})

const rootClass = computed(() => theme.value === 'dim' ? 'dark dim' : theme.value)

watch(() => appProps.theme, () => detectTheme())
</script>

<template>
  <div class="xi pointer-events-auto">
    <MainPanel v-if="mounted" :class="rootClass" @collapse="collapse" />
    <button
      v-else
      type="button"
      class="fixed top-3 right-5 flex items-center justify-center w-10 h-10 rounded-[11px] pointer-events-auto shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45),0_0_0_1px_rgba(255,255,255,0.06)] transition-transform duration-200 hover:-translate-y-px active:scale-[0.96]"
      title="Open MagicSync"
      aria-label="Open MagicSync"
      @click="open"
    >
      <span class="flex h-10 w-10 items-center justify-center rounded-[11px] bg-emerald-500 text-white shadow-lg"><AppIcon name="sparkle" :size="24" variant="Bold" /></span>
    </button>
  </div>
</template>
