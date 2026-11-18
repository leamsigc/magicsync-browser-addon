<script setup lang="ts">
import {computed, ref} from 'vue'
import AppIcon from './AppIcon.vue'
import Switch from '../../components/ui/switch/Switch.vue'
import {DEFAULT_BASE_URL, normalizeBaseUrl} from '../../lib/base-url'
import {siteUrl} from '../lib/exports'
import {formatCount} from '../lib/format'
import {appProps, updateAppProps} from '../lib/store'
import {user as currentUser} from '../lib/useData'
import {detectPlatform} from '../lib/platform'

const activePlatform = detectPlatform().label
const defaultBaseUrl = DEFAULT_BASE_URL
const baseUrl = ref<string>(appProps.baseUrl || DEFAULT_BASE_URL)

function saveBaseUrl(value: string): void {
  const normalized = normalizeBaseUrl(value)
  baseUrl.value = normalized
  updateAppProps({baseUrl: normalized})
}

const theme = ref<string>(appProps.theme || 'system')
const themeOptions = [
  {value: 'system', label: 'System'},
  {value: 'dark', label: 'Dark'},
  {value: 'dim', label: 'Dim'},
  {value: 'light', label: 'Light'},
]

const themeColor: Record<string, string> = {dark: '#0a0a0c', dim: '#15202b', light: '#ffffff'}

function setTheme(next: string): void {
  theme.value = next
  updateAppProps({theme: next as any})
  applyTheme(next)
}

function applyTheme(next?: string): void {
  const root = document.documentElement
  if (!root) return
  const selected = next || appProps.theme || 'system'
  let effective = selected
  if (selected === 'system') {
    const bg = window.getComputedStyle(document.body).backgroundColor
    effective = bg === 'rgb(21, 32, 43)' ? 'dim' : bg === 'rgb(255, 255, 255)' ? 'light' : 'dark'
  }
  root.style.setProperty('--xo-theme-bg', themeColor[effective] || themeColor.dark)
}

function toggle(key: string, value: boolean): void {
  updateAppProps({[key]: value} as any)
  if (key === 'isHideSidebar') document.body.classList.toggle('__hsb', value)
  if (key === 'hideChatbox') document.body.classList.toggle('__hcb', value)
}

const profile = computed(() => appProps.user)
const signedIn = computed(() => !!currentUser.value)
</script>

<template>
  <div class="flex flex-col gap-6 px-4 pt-4 pb-16 animate-fade-in">
    <div v-if="signedIn && profile" class="card flex items-center gap-3 p-3">
      <img :src="profile.profile_image_url_https?.replace(/_normal(\.[a-z]+)/i, '_200x200$1')" :alt="profile.name || ''" class="h-11 w-11 shrink-0 rounded-full object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10" />
      <div class="flex flex-col min-w-0 flex-1">
        <span class="inline-flex items-center gap-0.5 text-[14px] font-semibold truncate">
          <span class="truncate">{{ profile.name }}</span>
          <AppIcon v-if="profile.is_blue_verified" name="check" :size="15" class="text-[#1d9bf0]" />
        </span>
        <span class="text-footer truncate">
          @{{ profile.screen_name }}<template v-if="profile.followers_count != null"> · <span class="tabular-nums">{{ formatCount(profile.followers_count) }}</span> followers</template>
        </span>
      </div>
      <span class="inline-flex items-center gap-1.5 h-6 px-2 rounded-full text-[11px] font-medium text-emerald-700 bg-emerald-500/10 dark:text-emerald-300">
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />Signed in
      </span>
    </div>

    <section class="flex flex-col gap-2">
      <h2 class="label-section px-1">Appearance</h2>
      <div class="card flex flex-col divide-y">
        <div class="flex flex-col gap-3 p-4">
          <div class="flex flex-col gap-0.5">
            <label class="text-[13px] font-medium">Theme</label>
            <p class="text-footer">System follows the site's own display setting</p>
          </div>
          <div class="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
            <button v-for="option in themeOptions" :key="option.value" type="button" class="inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors" :class="theme === option.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'" @click="setTheme(option.value)">
              <span v-if="option.value === 'system'" class="h-3 w-3 rounded-full shadow-[inset_0_0_0_1px_rgba(128,128,128,0.35)]" style="background: linear-gradient(135deg, #fff 50%, #0a0a0c 50%)" />
              <span v-else class="h-3 w-3 rounded-full shadow-[inset_0_0_0_1px_rgba(128,128,128,0.35)]" :style="{backgroundColor: themeColor[option.value]}" />
              {{ option.label }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="label-section px-1">Layout on the site</h2>
      <div class="card flex flex-col divide-y">
        <div v-for="item in [
          {key: 'isHideSidebar', label: 'Hide sidebar', description: 'Hide trends and suggestions on the right'},
          {key: 'hideChatbox', label: 'Hide messages drawer', description: 'Hide the bottom-right messages drawer'},
          {key: 'isAutoResize', label: 'Auto resize', description: 'Widen the panel on large screens'},
          {key: 'isCloseToMainColumn', label: 'Dock to main column', description: 'Place the panel right next to X’s timeline'},
        ]" :key="item.key" class="flex items-center gap-4 px-4 py-3">
          <span class="flex flex-col gap-0.5 flex-1 min-w-0">
            <span class="text-[13px] text-zinc-900 dark:text-zinc-100 font-medium">{{ item.label }}</span>
            <span class="text-footer">{{ item.description }}</span>
          </span>
          <Switch :model-value="!!appProps[item.key]" @update:model-value="toggle(item.key, $event)" />
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="label-section px-1">Community cache</h2>
      <div class="card flex flex-col divide-y">
        <div class="flex items-center gap-4 px-4 py-3">
          <span class="flex flex-col gap-0.5 flex-1 min-w-0">
            <span class="text-[13px] text-zinc-900 dark:text-zinc-100 font-medium">Share public scans</span>
            <span class="text-footer">Public posts and scores only. Helps the next person open this profile without using their own rate limit. Your login stays in this browser.</span>
          </span>
          <Switch :model-value="appProps.shareCommunityCache !== false" @update:model-value="toggle('shareCommunityCache', $event)" />
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="label-section px-1">Service</h2>
      <div class="card flex flex-col divide-y">
        <div class="flex flex-col gap-2 p-4">
          <div class="flex flex-col gap-0.5">
            <label class="text-[13px] font-medium">Base URL</label>
            <p class="text-footer">Used for profile links and public scan uploads.</p>
          </div>
          <input
            type="url"
            class="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            :value="baseUrl"
            placeholder="https://magicsync.dev"
            @change="saveBaseUrl(($event.target as HTMLInputElement).value)"
          />
          <p class="text-[11px] text-muted-foreground">Default: {{ defaultBaseUrl }}</p>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="label-section px-1">Supported platforms</h2>
      <div class="card flex flex-col divide-y">
        <div class="flex items-center gap-2 px-4 py-3 text-[13px]">
          <span class="flex-1 text-muted-foreground">Available now</span>
          <span class="font-medium text-foreground">X · Instagram</span>
        </div>
        <div class="flex items-center gap-2 px-4 py-3 text-[13px]">
          <span class="flex-1 text-muted-foreground">Coming soon</span>
          <span class="font-medium text-muted-foreground">Facebook · LinkedIn</span>
        </div>
        <div class="flex items-center gap-2 px-4 py-3 text-[12px]">
          <span class="flex-1 text-muted-foreground">Current site</span>
          <span class="font-medium text-emerald-600 dark:text-emerald-400">{{ activePlatform }}</span>
        </div>
      </div>
    </section>

    <div class="flex flex-col gap-2 px-1 text-[11px] leading-4 text-muted-foreground">
      <span class="inline-flex items-start gap-1.5">
        <AppIcon name="lock" :size="13" class="mt-px shrink-0" />
        Your {{ activePlatform }} login stays in this browser. Public scans can join the community cache.
      </span>
      <a :href="siteUrl()" target="_blank" class="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors">{{ siteUrl() }} ↗</a>
    </div>
  </div>
</template>
