<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import AppIcon from './AppIcon.vue'
import DropdownMenu from '../../components/ui/dropdown-menu/DropdownMenu.vue'
import DropdownMenuContent from '../../components/ui/dropdown-menu/DropdownMenuContent.vue'
import DropdownMenuLabel from '../../components/ui/dropdown-menu/DropdownMenuLabel.vue'
import DropdownMenuTrigger from '../../components/ui/dropdown-menu/DropdownMenuTrigger.vue'
import Switch from '../../components/ui/switch/Switch.vue'
import Input from '../../components/ui/input/Input.vue'
import PostRow from './PostRow.vue'
import TweetCard from './TweetCard.vue'
import CopyMenu from './CopyMenu.vue'
import RefreshButton from './RefreshButton.vue'
import {getBaseline, getOutlier, sortedPosts} from '../lib/analytics'
import {getAllStatsHistory} from '../lib/db'
import {appProps, updateAppProps} from '../lib/store'
import type {Baseline, Outlier, StatsSnapshot, Tweet, User} from '../lib/types'

const props = withDefaults(defineProps<{
  data: Tweet[]
  user?: User
  baselineTweets?: Tweet[]
  title?: any
  type?: string
  label?: string
  className?: string
  previousPeriodEnabled?: boolean
  onSettingChange?: (patch: {period: number}) => Promise<void>
}>(), {})

const historyMap = ref<Record<string, StatsSnapshot[]>>({})
async function loadHistory(): Promise<void> {
  historyMap.value = await getAllStatsHistory()
}
onMounted(loadHistory)
watch(() => props.data, loadHistory)

const search = ref('')
const hideBoosted = ref(false)
const periodOffset = ref(0)
const changingPeriod = ref(false)
const hovered = ref<{target: HTMLElement; item: Tweet; user?: User; right: number; top: number} | undefined>()

let hoverTimer: ReturnType<typeof setTimeout> | undefined
function clearHover(): void {
  if (hoverTimer) clearTimeout(hoverTimer)
  hoverTimer = undefined
}
function scheduleClear(): void {
  clearHover()
  hoverTimer = setTimeout(() => { hovered.value = undefined }, 120)
}
onBeforeUnmount(clearHover)

const baseline = computed<Baseline>(() => getBaseline(props.baselineTweets?.length ? props.baselineTweets : props.data))
const outliers = computed<Record<string, Outlier>>(() => {
  const result: Record<string, Outlier> = {}
  for (const tweet of props.data) result[tweet.id] = getOutlier(tweet, baseline.value)
  return result
})
const boostedCount = computed(() => Object.values(outliers.value).filter((entry) => entry.isBoosted).length)

const sortKey = ref<string>(appProps.sort || 'outlier_score')
const desc = ref<boolean>(appProps.desc === undefined ? true : appProps.desc)
watch(() => appProps.sort, (value) => { if (value) sortKey.value = value })
watch(() => appProps.desc, (value) => { if (value !== undefined) desc.value = value })

const filtered = computed(() => {
  const needle = search.value.toLocaleLowerCase()
  return needle
    ? props.data.filter((tweet) => tweet.full_text?.toLocaleLowerCase().includes(needle) || tweet.id.includes(needle))
    : props.data
})
const visible = computed(() => {
  const posts = hideBoosted.value ? filtered.value.filter((tweet) => !outliers.value[tweet.id]?.isBoosted) : filtered.value
  return sortedPosts(posts, sortKey.value, desc.value, outliers.value)
})

const columns = [
  {key: 'created_at', label: 'Date', className: 'pl-3 pr-1 text-left'},
  {key: 'full_text', label: 'Post', className: 'px-1.5 text-left'},
  // Metric columns use compact icons (with the label as a tooltip) so header
  // labels don't overflow their narrow columns and cause a horizontal scroll.
  {key: 'outlier_score', label: 'Outlier score', icon: 'sparkle', className: 'px-1 text-right'},
  {key: 'view_count', label: 'Views', icon: 'views', className: 'px-1 text-right'},
  {key: 'favorite_count', label: 'Likes', icon: 'like', className: 'px-1 text-right'},
  {key: 'retweet_count', label: 'Reposts', icon: 'retweet', className: 'px-1 text-right'},
  {key: 'reply_count', label: 'Replies', icon: 'reply', className: 'px-1 text-right'},
  {key: 'bookmark_count', label: 'Bookmarks', icon: 'bookmark', className: 'pl-1 pr-3 text-right'},
]

function changeSort(event: MouseEvent): void {
  const key = (event.currentTarget as HTMLElement).dataset.name
  if (!key) return
  if (key !== sortKey.value) {
    sortKey.value = key
    updateAppProps({sort: key})
    desc.value = true
    updateAppProps({desc: true})
  } else {
    desc.value = !desc.value
    updateAppProps({desc: desc.value})
  }
}

const dateFormat = computed(() => !appProps.tweetListDateFormat || appProps.tweetListDateFormat === 'MM-DD-YY' ? 'MMM D' : appProps.tweetListDateFormat)

function onHover(payload: {target: HTMLElement; event: MouseEvent; user?: User; item: Tweet}): void {
  clearHover()
  const top = Math.max(16, Math.min(160, payload.event.clientY + 6))
  hovered.value = {
    target: payload.target,
    item: payload.item,
    user: payload.user,
    right: window.innerWidth - payload.target.getBoundingClientRect().left + 12,
    top,
  }
}

async function changePeriod(next: number): Promise<void> {
  if (!props.onSettingChange) return
  const previous = periodOffset.value
  changingPeriod.value = true
  periodOffset.value = next
  try {
    await props.onSettingChange({period: next})
  } catch (error) {
    periodOffset.value = previous
    console.error(error)
  } finally {
    changingPeriod.value = false
  }
}
</script>

<template>
  <div class="relative text-[13px]" :class="className">
    <!-- hover preview -->
    <div
      v-if="hovered"
      class="bg-popover text-popover-foreground shadow-xl fixed pointer-events-auto overscroll-contain animate-popover-in origin-top-right w-[440px] overflow-y-auto rounded-2xl"
      :style="{zIndex: 90, right: `${hovered.right}px`, top: `${hovered.top}px`, maxHeight: `calc(100vh - ${hovered.top + 16}px)`}"
      @mouseenter="clearHover"
      @mouseleave="scheduleClear"
    >
      <TweetCard :item="hovered.item" :user="hovered.user || user" :outlier="outliers[hovered.item.id]" :baseline="baseline" class="text-[15px] leading-[22px]" />
    </div>

    <!-- sticky header -->
    <div class="sticky top-0 z-20 theme-bg">
      <div class="flex flex-row items-center h-10 px-3 border-b">
        <slot name="title">{{ title }}</slot>
      </div>
      <div class="flex flex-row items-center h-10 px-3 gap-1 border-b">
        <label class="group/search relative flex flex-1 min-w-0 items-center">
          <svg viewBox="0 0 24 24" class="absolute left-2.5 pointer-events-none text-zinc-400 dark:text-white/35" width="14" height="14" fill="currentColor"><path :d="'M10.25 3.75a6.5 6.5 0 1 0 4.03 11.6l4.71 4.71 1.06-1.06-4.71-4.71a6.5 6.5 0 0 0-4.09-10.54zm-4.5 6.5a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0z'" /></svg>
          <Input v-model="search" placeholder="Search posts" aria-label="Search posts" class="h-7 pl-8 pr-14" @keydown.esc="search = ''" />
          <span v-if="search" class="absolute right-1.5 flex items-center gap-1">
            <span class="text-[11px] tabular-nums text-zinc-400">{{ filtered.length }}</span>
            <button type="button" class="icon-btn h-5 w-5 rounded-md" title="Clear search" @click="search = ''">
              <AppIcon name="x" :size="12" />
            </button>
          </span>
        </label>

        <div v-if="onSettingChange" class="flex items-center shrink-0">
          <button type="button" class="icon-btn" :disabled="changingPeriod" data-tooltip="Previous period" aria-label="Previous period" @click="changePeriod(periodOffset - 1)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M14.5 4.5 7 12l7.5 7.5" /></svg>
          </button>
          <span v-if="changingPeriod" class="mx-0.5 animate-spin text-emerald-500"><AppIcon name="refresh" :size="13" /></span>
          <button v-else-if="periodOffset !== 0" type="button" class="kbd h-5 px-1.5 hover:text-zinc-900 dark:hover:text-white" title="Back to the current period" @click="changePeriod(0)">
            {{ periodOffset > 0 ? `+${periodOffset}` : `-${Math.abs(periodOffset)}` }}
          </button>
          <button type="button" class="icon-btn" :disabled="changingPeriod || periodOffset >= 0" data-tooltip="Next period" aria-label="Next period" @click="changePeriod(periodOffset + 1)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" class="rotate-180"><path d="M14.5 4.5 7 12l7.5 7.5" /></svg>
          </button>
        </div>

        <DropdownMenu v-if="onSettingChange">
          <DropdownMenuTrigger as-child>
            <button type="button" class="icon-btn" data-tooltip="Table options">
              <AppIcon name="settings" :size="15" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent class="w-[296px] max-h-[calc(100vh-180px)] overflow-y-auto" align="end">
            <DropdownMenuLabel>Table options</DropdownMenuLabel>
            <div class="flex items-center gap-4 px-4 py-3">
              <span class="flex-1">
                <span class="block text-[13px] text-zinc-900 dark:text-zinc-100 font-medium">Hide boosted posts</span>
                <span class="block text-[11px] text-muted-foreground">{{ boostedCount }} paid or boosted {{ boostedCount === 1 ? 'post' : 'posts' }} detected</span>
              </span>
              <Switch :model-value="hideBoosted" @update:model-value="hideBoosted = !hideBoosted" />
            </div>
            <div class="flex items-center gap-4 px-4 py-3 border-t">
              <span class="flex-1">
                <span class="block text-[13px] text-zinc-900 dark:text-zinc-100 font-medium">Only older posts</span>
                <span class="block text-[11px] text-muted-foreground">When viewing a post, list only posts published before it</span>
              </span>
              <Switch :model-value="!!appProps.tweetListDisplayOlderTweetsEnable" @update:model-value="updateAppProps({tweetListDisplayOlderTweetsEnable: !appProps.tweetListDisplayOlderTweetsEnable})" />
            </div>
            <div class="px-4 pt-3 pb-4 border-t">
              <div class="flex items-baseline justify-between">
                <label class="text-[13px] font-medium">Date format</label>
                <a target="_blank" href="https://dayjs.org/docs/en/display/format" class="text-[11px] text-muted-foreground hover:text-emerald-600">day.js tokens ↗</a>
              </div>
              <Input :model-value="dateFormat" placeholder="e.g. MMM D" class="font-mono text-xs tabular-nums mt-2" @update:model-value="updateAppProps({tweetListDateFormat: $event})" />
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <CopyMenu
          class="shrink-0 ml-1"
          :tweets="visible"
          :user="user"
          :baseline="baseline"
          :boosted-count="boostedCount"
          :hide-boosted="hideBoosted"
          :can-toggle="!!onSettingChange || !!user"
          :label="label"
          @toggle-hide-boosted="hideBoosted = !hideBoosted"
        />
      </div>
    </div>

    <table class="w-full table-fixed tabular-nums">
      <colgroup>
        <col class="w-[56px]" /><col /><col class="w-[48px]" /><col class="w-[46px]" /><col class="w-[40px]" /><col class="w-[36px]" /><col class="w-[36px]" /><col class="w-[44px]" />
      </colgroup>
      <thead>
        <tr class="sticky top-20 z-10 theme-bg select-none">
          <th
            v-for="column in columns"
            :key="column.key"
            :data-name="column.key"
            :title="column.icon ? column.label : undefined"
            :aria-label="column.label"
            :aria-sort="sortKey === column.key ? (desc ? 'descending' : 'ascending') : 'none'"
            class="h-8 cursor-pointer font-medium text-[11px] uppercase tracking-[0.05em] transition-[color,box-shadow] duration-150 ease-out"
            :class="[column.className, sortKey === column.key ? 'text-foreground shadow-[inset_0_-1.5px_0_currentColor]' : 'text-[#536471] dark:text-[#71767b] hover:text-zinc-900 dark:hover:text-[#e7e9ea] shadow-[inset_0_-1px_0_var(--border)]']"
            @click="changeSort"
          >
            <span class="inline-flex items-center gap-0.5 align-middle" :class="column.icon ? 'flex-row-reverse' : ''">
              <AppIcon v-if="column.icon" :name="column.icon" :size="13" class="shrink-0" />
              <span v-else>{{ column.label }}</span>
              <svg viewBox="0 0 8 8" width="8" height="8" fill="none" aria-hidden="true" class="shrink-0 transition-transform" :class="[sortKey === column.key ? 'opacity-100' : 'opacity-0', !desc && 'rotate-180']">
                <path d="M1.5 3 4 5.5 6.5 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <PostRow
          v-for="tweet in visible"
          :key="`t-${tweet.id}`"
          :item="tweet"
          :user="user"
          :outlier="outliers[tweet.id]"
          :baseline="baseline"
          :history="historyMap[tweet.id]"
          :type="type"
          :sort-key="sortKey"
          :date-format="dateFormat"
          @hover="onHover"
          @leave="scheduleClear"
        />
      </tbody>
    </table>

    <div v-if="search && !visible.length" class="flex flex-col items-center gap-1 px-8 py-12 text-center">
      <p class="text-[13px] font-medium">No posts match “{{ search }}”</p>
      <button type="button" class="text-xs text-emerald-600 dark:text-emerald-400 hover:underline underline-offset-2" @click="search = ''">Clear search</button>
    </div>
  </div>
</template>
