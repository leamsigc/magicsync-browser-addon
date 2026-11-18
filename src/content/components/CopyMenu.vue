<script setup lang="ts">
import {computed} from 'vue'
import AppIcon from './AppIcon.vue'
import DropdownMenu from '../../components/ui/dropdown-menu/DropdownMenu.vue'
import DropdownMenuContent from '../../components/ui/dropdown-menu/DropdownMenuContent.vue'
import DropdownMenuItem from '../../components/ui/dropdown-menu/DropdownMenuItem.vue'
import DropdownMenuLabel from '../../components/ui/dropdown-menu/DropdownMenuLabel.vue'
import DropdownMenuSeparator from '../../components/ui/dropdown-menu/DropdownMenuSeparator.vue'
import DropdownMenuTrigger from '../../components/ui/dropdown-menu/DropdownMenuTrigger.vue'
import Switch from '../../components/ui/switch/Switch.vue'
import {aiPrompt, copyToClipboard, exportCsv, exportJson, markdownForPosts, notifyCopied, shareOnX, shareText} from '../lib/exports'
import {getOutlier} from '../lib/analytics'
import {useToast} from './useToast'
import type {Baseline, Tweet, User} from '../lib/types'

const props = defineProps<{
  tweets: Tweet[]
  user?: User
  baseline: Baseline
  boostedCount?: number
  hideBoosted?: boolean
  canToggle?: boolean
  label?: string
}>()

const emit = defineEmits<{
  toggleHideBoosted: []
}>()

const toast = useToast()
const count = computed(() => props.tweets.length)
const boosted = computed(() => props.boostedCount || 0)
const showHideBoosted = computed(() => !!props.canToggle && boosted.value > 0)

async function copyPrompt(): Promise<void> {
  const text = aiPrompt(props.tweets, {user: props.user, baseline: props.baseline, label: props.label})
  const ok = await copyToClipboard(text)
  toast.success(ok ? 'Copied AI Outlier & Hook Analysis Prompt' : 'Couldn\'t copy')
  if (ok) notifyCopied()
}

async function copyAll(): Promise<void> {
  const text = markdownForPosts(props.tweets, {user: props.user, baseline: props.baseline, label: props.label})
  const ok = await copyToClipboard(text)
  toast.success(ok ? `Copied ${count.value} posts with outlier scores for AI` : 'Couldn\'t copy')
  if (ok) notifyCopied()
}

async function copyTop(): Promise<void> {
  const scored = props.tweets.map((tweet) => ({tweet, metrics: getOutlier(tweet, props.baseline)}))
  const organic = scored.filter((entry) => !entry.metrics.isBoosted)
  const ranked = (organic.length ? organic : scored)
    .sort((a, b) => b.metrics.score - a.metrics.score || (b.tweet.view_count || 0) - (a.tweet.view_count || 0))
    .slice(0, 10)
    .map((entry) => entry.tweet)
  const text = markdownForPosts(ranked, {user: props.user, baseline: props.baseline, label: 'Top 10 Organic Outliers'})
  const ok = await copyToClipboard(text)
  toast.success(ok ? `Copied top ${ranked.length} organic outliers for AI` : 'Couldn\'t copy')
  if (ok) notifyCopied()
}

function share(): void {
  shareOnX(shareText(props.tweets, props.baseline, props.user))
}

function csv(): void {
  exportCsv(props.tweets, {user: props.user, baseline: props.baseline, label: props.label})
  toast.success(`Exported ${count.value} posts to CSV`)
}

function json(): void {
  exportJson(props.tweets, {user: props.user, baseline: props.baseline, label: props.label})
  toast.success(`Exported ${count.value} posts to JSON`)
}
</script>

<template>
  <div class="relative flex items-center" @click.stop>
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <div class="inline-flex items-stretch h-7 rounded-lg overflow-hidden text-xs font-semibold bg-emerald-600 text-white shadow-sm dark:bg-emerald-500 dark:text-emerald-950">
          <button
            type="button"
            class="flex items-center gap-1.5 pl-2.5 pr-2 whitespace-nowrap cursor-pointer transition-colors duration-150 hover:bg-white/15 active:scale-[0.97]"
            data-tooltip="Copy visible posts with outlier scores & metrics for AI"
            @click="copyAll"
          >
            <AppIcon name="sparkle" :size="13" variant="Bold" />
            <span>Copy AI</span>
          </button>
          <span aria-hidden="true" class="w-px my-1.5 bg-white/25 dark:bg-emerald-950/25" />
          <button
            type="button"
            class="flex items-center justify-center w-6 cursor-pointer transition-colors duration-150 hover:bg-white/15"
            title="More AI copy & export options"
            aria-label="More AI copy & export options"
          >
            <svg viewBox="0 0 8 8" width="11" height="11" fill="none" aria-hidden="true">
              <path d="M1.5 3 4 5.5 6.5 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>
      </DropdownMenuTrigger>
      <DropdownMenuContent class="w-[292px]" align="end">
        <DropdownMenuLabel>Copy for AI</DropdownMenuLabel>
        <DropdownMenuItem class="py-2" @select.prevent="copyPrompt">
          <span class="flex shrink-0 items-center justify-center h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"><AppIcon name="sparkle" :size="15" variant="Bold" /></span>
          <span class="flex flex-col min-w-0">
            <span class="font-medium">Copy Outlier Prompt for AI</span>
            <span class="text-[11.5px] leading-4 text-muted-foreground">Top 20 organic outliers + a prompt to extract hooks &amp; templates</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem class="py-2" @select.prevent="copyAll">
          <span class="flex shrink-0 items-center justify-center h-7 w-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400"><AppIcon name="copy" :size="15" /></span>
          <span class="flex flex-col min-w-0">
            <span class="font-medium">Copy All Visible <span class="tabular-nums text-zinc-400">({{ count }})</span></span>
            <span class="text-[11.5px] leading-4 text-muted-foreground">Markdown with outlier ×, post type, save rate, URL &amp; full text</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem class="py-2" @select.prevent="copyTop">
          <span class="flex shrink-0 items-center justify-center h-7 w-7 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400"><AppIcon name="chart" :size="15" /></span>
          <span class="flex flex-col min-w-0">
            <span class="font-medium">Copy Top 10 Organic Outliers</span>
            <span class="text-[11.5px] leading-4 text-muted-foreground">Ranked highest to lowest vs. median baseline</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem class="py-2" @select.prevent="share">
          <span class="flex shrink-0 items-center justify-center h-7 w-7 rounded-lg bg-zinc-500/10 text-zinc-700 dark:text-white/70"><AppIcon name="upload" :size="15" /></span>
          <span class="flex flex-col min-w-0">
            <span class="font-medium">Share top outlier on X</span>
            <span class="text-[11.5px] leading-4 text-muted-foreground">Post the top organic result and tag MagicSync</span>
          </span>
        </DropdownMenuItem>
        <template v-if="showHideBoosted">
          <DropdownMenuSeparator />
          <div class="flex items-center gap-2 px-2 py-2">
            <AppIcon name="bolt" :size="15" variant="Bold" class="shrink-0 text-violet-600 dark:text-violet-400" />
            <span class="flex-1">Hide boosted posts <span class="tabular-nums text-zinc-400">({{ boosted }})</span></span>
            <Switch :model-value="hideBoosted" @update:model-value="emit('toggleHideBoosted')" />
          </div>
        </template>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Export</DropdownMenuLabel>
        <DropdownMenuItem @select.prevent="csv">
          <AppIcon name="file" :size="15" class="shrink-0 text-zinc-500" />
          <span class="flex-1">Export CSV</span>
          <span class="kbd">{{ count }} rows</span>
        </DropdownMenuItem>
        <DropdownMenuItem @select.prevent="json">
          <AppIcon name="bracket" :size="15" class="shrink-0 text-zinc-500" />
          <span class="flex-1">Export JSON</span>
          <span class="kbd">{{ count }} posts</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
