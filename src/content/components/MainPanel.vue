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
import {appProps, currentView, updateAppProps, visible} from '../lib/store'
import {actualPeriod, busy, periodOptions, selectPeriod, user} from '../lib/useData'

const emit = defineEmits<{collapse: []}>()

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
  <div class="fixed right-0 top-0 z-[9998] flex flex-col w-[460px] max-w-full pointer-events-auto h-screen text-[13px] text-zinc-900 dark:text-zinc-50 theme-bg border-l shadow-[-12px_0_32px_-16px_rgba(0,0,0,0.18)]">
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
</template>
