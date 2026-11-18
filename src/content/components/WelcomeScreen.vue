<script setup lang="ts">
import {computed} from 'vue'
import AppIcon from './AppIcon.vue'
import {siteUrl, siteProfileUrl} from '../lib/exports'
import {currentScreenName} from '../lib/format'
import {detectPlatform} from '../lib/platform'

const props = withDefaults(defineProps<{screenName?: string; embedded?: boolean; onNavigateToSettings?: () => void}>(), {
  embedded: false,
})

const loginUrl = computed(() => detectPlatform().id === 'instagram' ? 'https://www.instagram.com/accounts/login/' : 'https://x.com/i/flow/login')
const platformLabel = computed(() => detectPlatform().label)
const handle = computed(() => (props.screenName || currentScreenName() || '').replace(/^@/, '').trim() || null)

const samples = [
  {text: 'who\'s gonna tell him AI agents can read his sitemap', score: '158×', tier: 'mega'},
  {text: 'I lived in Dubai for 2 years and moved to Seoul', score: '85.1×', tier: 'mega'},
  {text: 'The 5 frameworks in this article are everything I do', score: '22.1×', tier: 'boosted'},
  {text: 'Friend runs a small e-commerce brand doing $80k/mo', score: '3.4×', tier: 'high'},
]

const tierClass: Record<string, string> = {
  mega: 'bg-emerald-500 text-white dark:bg-emerald-400 dark:text-emerald-950 font-semibold',
  high: 'bg-emerald-500/10 text-emerald-700 ring-1 ring-inset ring-emerald-600/25 dark:text-emerald-300 font-semibold',
  boosted: 'bg-violet-500/10 text-violet-700 ring-1 ring-inset ring-violet-500/25 dark:text-violet-300 font-medium',
}
</script>

<template>
  <div class="relative flex flex-col overflow-hidden theme-bg" :class="embedded ? 'min-h-full py-6' : 'min-h-screen'">
    <div aria-hidden="true" class="pointer-events-none absolute -top-40 left-1/2 h-80 w-[520px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl" />
    <button v-if="onNavigateToSettings" class="icon-btn absolute top-2 right-11 z-10" title="Settings" aria-label="Settings" @click="onNavigateToSettings">
      <AppIcon name="settings" :size="17" />
    </button>

    <div class="relative flex flex-1 flex-col items-center justify-center px-8 py-10">
      <div class="mb-4 flex h-14 w-14 items-center justify-center rounded-[15px] bg-emerald-500 text-white shadow-[0_12px_32px_-8px_rgba(16,185,129,0.45)] animate-fade-in">
        <AppIcon name="sparkle" :size="30" variant="Bold" />
      </div>
      <h1 class="text-[26px] font-semibold tracking-[-0.025em] leading-8">MagicSync</h1>

      <template v-if="handle">
        <span class="mt-2 inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-xs font-medium text-emerald-700 bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-300">
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />@{{ handle }}
        </span>
        <p class="mt-2.5 max-w-[310px] text-center text-[13.5px] leading-[20px] text-muted-foreground text-balance">
          View @{{ handle }}'s ranked posts on {{ siteUrl() }}, or log in to {{ platformLabel }} to scan their full timeline in this panel.
        </p>
      </template>
      <p v-else class="mt-2 max-w-[300px] text-center text-[14px] leading-[21px] text-muted-foreground text-balance">
        Find any profile's top organic posts and copy them to AI in one click.
      </p>

      <div aria-hidden="true" class="card mt-6 w-full max-w-[340px] overflow-hidden text-[12.5px] select-none">
        <div v-for="(sample, index) in samples" :key="sample.text" class="flex items-center gap-3 h-9 px-3" :class="[index > 0 && 'border-t', sample.tier === 'boosted' && 'opacity-60']">
          <span class="flex-1 truncate text-zinc-700 dark:text-white/75">{{ sample.text }}</span>
          <span class="inline-flex items-center h-[18px] px-1.5 rounded-[5px] text-[11px] leading-none tabular-nums" :class="tierClass[sample.tier]">
            {{ sample.tier === 'boosted' ? '⚡ ' : '' }}{{ sample.score }}
          </span>
        </div>
      </div>

      <template v-if="handle">
        <a :href="siteProfileUrl(handle)" target="_blank" rel="noreferrer" class="btn-primary mt-6 h-11 w-full max-w-[340px] px-4 text-[14.5px]">
          <AppIcon name="sparkle" :size="16" />
          <span class="truncate">View @{{ handle }} on {{ siteUrl() }} ↗</span>
        </a>
        <a :href="loginUrl" class="btn-secondary mt-2.5 h-10 w-full max-w-[340px] px-4 text-[13.5px]">
          <AppIcon name="x" :size="15" />
          Log in to {{ platformLabel }} to start
        </a>
      </template>
      <template v-else>
        <a :href="loginUrl" class="btn-primary mt-6 h-11 w-full max-w-[340px] px-4 text-[15px]">
          <AppIcon name="x" :size="17" />
          Log in to {{ platformLabel }} to start
        </a>
        <a :href="`${siteUrl()}/leaderboard`" target="_blank" rel="noreferrer" class="btn-secondary mt-2.5 h-10 w-full max-w-[340px] px-4 text-[13.5px]">
          <AppIcon name="chart" :size="15" />
          Browse top outliers on {{ siteUrl() }} ↗
        </a>
      </template>

      <p class="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <AppIcon name="lock" :size="14" class="text-emerald-600 dark:text-emerald-400" />
        Your X login stays in this browser
      </p>
    </div>
  </div>
</template>
