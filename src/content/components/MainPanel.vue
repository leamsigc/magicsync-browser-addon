<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import AppIcon from './AppIcon.vue'
import DropdownMenu from '../../components/ui/dropdown-menu/DropdownMenu.vue'
import DropdownMenuContent from '../../components/ui/dropdown-menu/DropdownMenuContent.vue'
import DropdownMenuItem from '../../components/ui/dropdown-menu/DropdownMenuItem.vue'
import DropdownMenuTrigger from '../../components/ui/dropdown-menu/DropdownMenuTrigger.vue'
import PostsPanel from './PostsPanel.vue'
import SettingsPanel from './SettingsPanel.vue'
import WelcomeScreen from './WelcomeScreen.vue'
import {currentScreenName} from '../lib/format'
import {appProps, appSize, currentView, updateAppProps, visible} from '../lib/store'
import {actualPeriod, busy, periodOptions, selectPeriod, user} from '../lib/useData'

const emit = defineEmits<{collapse: []}>()

// Layout settings mirror the original extension: "Auto resize" widens the
// panel's positioning wrapper on larger screens, and "Dock to main column"
// offsets it from the right edge so it sits beside X's timeline.
const AUTO_RESIZE_PAD: Record<string, string | undefined> = {
  sm: undefined,
  md: '157px',
  lg: '250px',
  xl: 'calc(50vw - 460px)',
}
const DOCK_LEFT: Record<string, string | undefined> = {
  sm: undefined,
  md: 'calc(142px + 50vw)',
  lg: 'calc(235px + 50vw)',
  xl: 'calc(234px + 50vw)',
}
const autoResize = computed(() => !!appProps.isAutoResize && appSize.value !== 'sm')
const docked = computed(() => !!appProps.isCloseToMainColumn)

// Draggable resize handle (only when auto-resize is enabled).
const MIN_PANEL_WIDTH = 360
const panelWidth = ref<number>(Math.max(MIN_PANEL_WIDTH, appProps.panelWidth || 460))
const panelInnerStyle = computed(() => autoResize.value ? {width: `${panelWidth.value}px`} : {})

const panelWrapperStyle = computed(() => {
  if (docked.value) return {left: DOCK_LEFT[appSize.value]}
  if (autoResize.value) {
    // Keep the panel anchored to the right edge as its width changes.
    const delta = panelWidth.value - 460
    const pad = AUTO_RESIZE_PAD[appSize.value]
    if (!pad) return {}
    if (appSize.value === 'xl') return {paddingLeft: `calc(50vw - ${panelWidth.value}px)`}
    const base = parseInt(String(pad), 10)
    return {paddingLeft: `${base - delta}px`}
  }
  return {}
})
const showPanelBorder = computed(() => !(autoResize.value && appSize.value === 'xl'))

let resizing = false
let resizeStartX = 0
let resizeStartWidth = 0

function onResizeDown(event: PointerEvent): void {
  if (!autoResize.value) return
  event.preventDefault()
  resizing = true
  resizeStartX = event.clientX
  resizeStartWidth = panelWidth.value
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  window.addEventListener('pointermove', onResizeMove)
  window.addEventListener('pointerup', onResizeUp)
}

function onResizeMove(event: PointerEvent): void {
  if (!resizing) return
  // The panel is docked to the right, so dragging left makes it wider.
  const delta = resizeStartX - event.clientX
  const max = Math.max(MIN_PANEL_WIDTH, window.innerWidth - 160)
  panelWidth.value = Math.max(MIN_PANEL_WIDTH, Math.min(max, resizeStartWidth + delta))
}

function onResizeUp(): void {
  if (!resizing) return
  resizing = false
  updateAppProps({panelWidth: panelWidth.value})
  window.removeEventListener('pointermove', onResizeMove)
  window.removeEventListener('pointerup', onResizeUp)
}

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onResizeMove)
  window.removeEventListener('pointerup', onResizeUp)
})

const profile = computed(() => user.value)
const handle = computed(() => profile.value?.screen_name || currentScreenName() || '')
const isSettings = computed(() => currentView.value === 'settings')
const selectedPeriod = computed(() => periodOptions.find((option) => option.value === actualPeriod.value)?.label.replace('Last ', '') || `${actualPeriod.value} days`)

function setView(next: 'tweets' | 'settings'): void {
  currentView.value = next
  updateAppProps({currentPath: next === 'settings' ? '/settings' : '/'})
}

const loading = ref(!profile.value)
onMounted(() => { loading.value = false })
onBeforeUnmount(() => {})

let initialized = false
onMounted(() => {
  if (!initialized) {
    initialized = true
    // Data initialization is wired by the content entrypoint.
  }
})
</script>

<template>
  <div
    class="xi fixed right-0 top-0 z-[9998] pointer-events-none"
    :class="autoResize ? 'w-[50vw]' : ''"
    :style="panelWrapperStyle"
  >
  <div
    class="relative flex flex-col w-[460px] max-w-full pointer-events-auto h-screen text-[13px] text-zinc-900 dark:text-zinc-50 theme-bg"
    :class="showPanelBorder ? 'border-l shadow-[-12px_0_32px_-16px_rgba(0,0,0,0.18)]' : ''"
    :style="panelInnerStyle"
  >
    <div
      v-if="autoResize"
      class="absolute left-0 top-0 z-30 flex h-full w-2 cursor-col-resize items-center justify-center group/resize"
      title="Drag to resize panel"
      @pointerdown="onResizeDown"
    >
      <span class="h-10 w-0.5 rounded-full bg-zinc-300/70 dark:bg-zinc-600 group-hover/resize:bg-emerald-500 transition-colors" />
    </div>
    <header class="flex flex-row shrink-0 items-center h-11 pl-3 pr-3 gap-1.5 border-b z-50">
      <button type="button" class="flex items-center gap-2 min-w-0 h-7 pr-1.5 -ml-1 pl-1 rounded-lg transition-colors hover:bg-accent/50" :title="isSettings ? 'Back to posts' : handle ? `@${handle}` : 'MagicSync'" @click="setView('tweets')">
        <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white"><AppIcon name="sparkle" :size="16" variant="Bold" /></span>
        <template v-if="!isSettings">
          <span v-if="profile?.screen_name" class="text-[13px] font-semibold tracking-[-0.01em] truncate">@{{ profile.screen_name }}</span>
          <span v-else class="text-[13px] text-muted-foreground">Loading profile…</span>
        </template>
        <span v-else class="text-[13px] font-semibold tracking-[-0.01em]">Settings</span>
      </button>

      <div class="flex-1" />

      <DropdownMenu v-if="!isSettings">
        <DropdownMenuTrigger as-child>
          <button type="button" class="inline-flex items-center gap-1.5 h-7 pl-2 pr-1.5 rounded-lg bg-muted shadow-sm text-xs font-medium tabular-nums whitespace-nowrap transition-colors hover:bg-accent" :class="busy && 'opacity-60 cursor-not-allowed'" :disabled="busy">
            <AppIcon v-if="busy" name="refresh" :size="13" class="animate-spin text-emerald-500" />
            <AppIcon v-else name="clock" :size="13" class="text-light" />
            <span>{{ selectedPeriod }}</span>
            <svg viewBox="0 0 8 8" width="11" height="11" fill="none" aria-hidden="true"><path d="M1.5 3 4 5.5 6.5 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent class="w-[156px]" align="end">
          <DropdownMenuItem v-for="option in periodOptions" :key="option.value" :disabled="busy" @select.prevent="selectPeriod(option.value)">
            {{ option.label }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <button type="button" class="icon-btn" :title="isSettings ? 'Close settings' : 'Settings'" @click="setView(isSettings ? 'tweets' : 'settings')">
        <AppIcon name="settings" :size="17" />
      </button>
      <button type="button" class="icon-btn" title="Collapse panel" aria-label="Collapse panel" @click="emit('collapse')">
        <AppIcon name="x" :size="17" />
      </button>
    </header>

    <div id="ms-main" class="flex-1 min-h-0 relative overflow-x-auto overflow-y-auto">
      <template v-if="isSettings">
        <SettingsPanel />
      </template>
      <template v-else-if="profile === undefined">
        <div class="flex items-center justify-center p-6 text-muted-foreground"><AppIcon name="refresh" :size="18" class="animate-spin" /></div>
      </template>
      <template v-else-if="!profile && !handle">
        <WelcomeScreen :on-navigate-to-settings="() => setView('settings')" />
      </template>
      <template v-else>
        <PostsPanel />
      </template>
    </div>
  </div>
  </div>
</template>
