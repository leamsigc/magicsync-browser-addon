<script setup lang="ts">
import {computed} from 'vue'
import AppIcon from './AppIcon.vue'
import {formatCount, relativeTime, parseTweetText, postType, quotedScreenName} from '../lib/format'
import {tierClass} from '../lib/analytics'
import {copyToClipboard, markdownForPost, notifyCopied} from '../lib/exports'
import {useToast} from './useToast'
import type {Baseline, Outlier, StatsSnapshot, Tweet, User} from '../lib/types'

const props = defineProps<{
  item: Tweet
  user?: User
  outlier?: Outlier
  baseline?: Baseline
  history?: StatsSnapshot[]
  sortKey?: string
  dateFormat?: string
  type?: string
}>()

const emit = defineEmits<{
  hover: [payload: {target: HTMLElement; event: MouseEvent; user?: User; item: Tweet}]
  leave: []
}>()

const toast = useToast()

const text = computed(() => parseTweetText(props.item.full_text, props.item).textContent.trim())
const type = computed(() => postType(props.item))
const isSpecial = computed(() => (!props.type || props.type === 'all') && type.value !== 'tweet')
const badge = computed(() => {
  if (type.value === 'quote') {
    const name = quotedScreenName(props.item)
    return name ? `Quote of @${name}` : 'Quote post'
  }
  return props.item.in_reply_to_screen_name ? `Reply to @${props.item.in_reply_to_screen_name}` : 'Reply'
})

const dateLabel = computed(() => {
  const format = !props.dateFormat || props.dateFormat === 'MM-DD-YY' ? 'MMM D' : props.dateFormat
  return relativeTime(props.item.created_at, format)
})

const viewDelta = computed(() => {
  const h = props.history
  if (!h || h.length < 2) return 0
  return h[h.length - 1].views - h[0].views
})
const historyTitle = computed(() => {
  const h = props.history
  if (!h || h.length < 2) return 'Views'
  const lines = h.slice(-5).map((s, i) => {
    const d = i > 0 ? s.views - h[h.length - 5 + i - 1]?.views : 0
    return `${new Date(s.ts).toLocaleString()} — ${s.views.toLocaleString()} views${d ? ` (+${d.toLocaleString()})` : ''}`
  })
  return `Views over time (${h.length} checks)\n${lines.join('\n')}`
})

const scoreTitle = computed(() => {
  const metrics = props.outlier
  if (!metrics || metrics.score <= 0) return 'Outlier multiplier vs median baseline'
  if (metrics.isBoosted) {
    return `Boosted / Paid Reach: ${metrics.rawViewsFormatted} raw views (${formatCount(props.item.view_count || 0)}) vs ${metrics.formatted} organic engagement · ${metrics.likeRate.toFixed(2)}% like rate`
  }
  return `${metrics.formatted} organic outlier (${formatCount(props.item.view_count || 0)} views vs ${formatCount(Math.round(props.baseline?.medianViews || 0))} median) · ${metrics.bookmarkRate.toFixed(2)}% save rate`
})

function column(key: string, value: number, extra?: string) {
  const active = props.sortKey === key
  return `px-1 text-right whitespace-nowrap text-[12.5px] tabular-nums ${active ? 'font-medium' : 'text-[#536471] dark:text-[#71767b]'} ${extra || ''}`
}

function onHover(event: MouseEvent): void {
  emit('hover', {target: event.currentTarget as HTMLElement, event, user: props.user, item: props.item})
}

async function copyForAi(event: MouseEvent): Promise<void> {
  event.stopPropagation()
  const baseline = props.baseline || {medianViews: 0, medianEngagement: 0, medianBookmarks: 0, medianLikeRate: 0.4, sampleSize: 0}
  const ok = await copyToClipboard(markdownForPost(props.item, baseline, props.user))
  if (!ok) {
    toast.error('Couldn\'t copy')
    return
  }
  notifyCopied()
  toast.success('Copied with metrics for AI')
}

async function copyText(event: MouseEvent): Promise<void> {
  event.stopPropagation()
  const ok = await copyToClipboard(props.item.full_text)
  toast.success(ok ? 'Copied text' : 'Couldn\'t copy')
}
</script>

<template>
  <tr
    class="group h-8 border-b border-zinc-950/[0.045] dark:border-white/[0.045] transition-colors duration-100 ease-out hover:bg-accent/40"
    @mouseover="onHover"
    @mouseleave="emit('leave')"
  >
    <td
      class="pl-3 pr-1.5 whitespace-nowrap text-[12px] tabular-nums"
      :class="sortKey === 'created_at' ? 'text-zinc-900 dark:text-[#e7e9ea] font-medium' : 'text-[#536471] dark:text-[#71767b]'"
      :title="relativeTime(item.created_at, 'MMM D, YYYY h:mm A')"
    >{{ dateLabel }}</td>
    <td class="px-1.5 relative max-w-0 w-full">
      <a :href="`/${user?.screen_name || ''}/status/${item.id}`" class="group/link block truncate text-zinc-900 dark:text-[#e7e9ea] transition-colors duration-100 ease-out" @click.prevent>
        <span v-if="isSpecial" class="mr-1.5 inline-block rounded-sm px-1 py-px text-[10px] leading-[14px] font-medium tracking-[0.01em] align-middle bg-zinc-950/5 text-[#536471] dark:bg-white/10 dark:text-[#71767b]" :title="badge">
          {{ type === 'quote' ? 'QT' : 'Reply' }}
        </span>
        <span class="group-hover/link:underline">{{ text || 'No text' }}</span>
      </a>
      <div class="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-px p-0.5 rounded-lg bg-popover shadow-md opacity-0 pointer-events-none transition-opacity duration-100 ease-out group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto">
        <button type="button" class="icon-btn h-6 w-6 rounded-md text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300" title="Copy for AI (post + outlier metrics)" @click="copyForAi">
          <AppIcon name="sparkle" :size="13" variant="Bold" />
        </button>
        <button type="button" class="icon-btn h-6 w-6 rounded-md" title="Copy text" @click="copyText">
          <AppIcon name="copy" :size="13" />
        </button>
      </div>
    </td>
    <td class="px-1 text-right whitespace-nowrap text-[12.5px] tabular-nums" :class="outlier ? tierClass(outlier.tier) : 'text-[#536471] dark:text-[#71767b]'" :title="scoreTitle">
      <span v-if="outlier && outlier.score > 0" class="inline-flex items-center justify-end gap-0.5">
        <AppIcon v-if="outlier.isBoosted" name="bolt" :size="10" variant="Bold" />
        {{ outlier.formatted }}
      </span>
      <span v-else>-</span>
    </td>
    <td :class="column('view_count', item.view_count || 0)" :title="historyTitle">
      {{ formatCount(item.view_count || 0) }}<span v-if="viewDelta > 0" class="ml-0.5 text-[9px] text-emerald-600 dark:text-emerald-400">+{{ formatCount(viewDelta) }}</span>
    </td>
    <td :class="column('favorite_count', item.favorite_count || 0)">{{ formatCount(item.favorite_count || 0) }}</td>
    <td :class="column('retweet_count', (item.retweet_count || 0) + (item.quote_count || 0))">{{ formatCount((item.retweet_count || 0) + (item.quote_count || 0)) }}</td>
    <td :class="column('reply_count', item.reply_count || 0)">{{ formatCount(item.reply_count || 0) }}</td>
    <td :class="column('bookmark_count', item.bookmark_count || 0, 'pl-1 pr-3')">{{ formatCount(item.bookmark_count || 0) }}</td>
  </tr>
</template>
