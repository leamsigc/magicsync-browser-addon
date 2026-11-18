<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import AppIcon from './AppIcon.vue'
import DropdownMenu from '../../components/ui/dropdown-menu/DropdownMenu.vue'
import DropdownMenuContent from '../../components/ui/dropdown-menu/DropdownMenuContent.vue'
import DropdownMenuItem from '../../components/ui/dropdown-menu/DropdownMenuItem.vue'
import DropdownMenuLabel from '../../components/ui/dropdown-menu/DropdownMenuLabel.vue'
import DropdownMenuTrigger from '../../components/ui/dropdown-menu/DropdownMenuTrigger.vue'
import PostTable from './PostTable.vue'
import RefreshButton from './RefreshButton.vue'
import WelcomeScreen from './WelcomeScreen.vue'
import EmptyState from './EmptyState.vue'
import {SITE_URL, reviewPrompt, shareOnX} from '../lib/exports'
import {currentScreenName, isRetweet} from '../lib/format'
import {getBaseline} from '../lib/analytics'
import {appProps, periodOptions, updateAppProps} from '../lib/store'
import {
  actualPeriod, busy, fetchError, isLoggedIn, partial, period, refreshKey, retryFetch,
  selectPeriod, tweets, user,
} from '../lib/useData'

const postTypes = [
  {value: 'all', label: 'All'},
  {value: 'tweets', label: 'Tweets'},
  {value: 'quotes', label: 'Quotes'},
  {value: 'replies', label: 'Replies'},
]

const selectedType = ref('all')
const handle = computed(() => user.value?.screen_name || currentScreenName() || '')
const signedIn = computed(() => isLoggedIn())
const filtered = computed(() => tweets.value.filter((tweet) => !isRetweet(tweet)))

const typeOptions = computed(() => postTypes.map((option) => {
  const count = option.value === 'all'
    ? filtered.value.length
    : filtered.value.filter((tweet) => {
        const isReply = !!(tweet.in_reply_to_status_id_str || tweet.full_text?.startsWith('@') || (tweet.conversation_id_str && tweet.id !== tweet.conversation_id_str))
        const isQuote = !!(tweet.is_quote_status || tweet.quoted_status_id_str || tweet.quoted_status_result)
        return option.value === 'replies' ? isReply : option.value === 'quotes' ? isQuote : !isReply && !isQuote
      }).length
  return {...option, count}
}))

const visibleTweets = computed(() => {
  if (selectedType.value === 'all') return filtered.value
  return filtered.value.filter((tweet) => {
    const isReply = !!(tweet.in_reply_to_status_id_str || tweet.full_text?.startsWith('@') || (tweet.conversation_id_str && tweet.id !== tweet.conversation_id_str))
    const isQuote = !!(tweet.is_quote_status || tweet.quoted_status_id_str || tweet.quoted_status_result)
    return selectedType.value === 'replies' ? isReply : selectedType.value === 'quotes' ? isQuote : !isReply && !isQuote
  })
})

const showReview = computed(() => (appProps.aiCopyCount || 0) >= 3 && !appProps.reviewAskDismissed)

function dismissReview(): void {
  updateAppProps({reviewAskDismissed: true})
}

async function changePeriodForOffset(patch: {period: number}): Promise<void> {
  const base = actualPeriod.value === -1 ? 365 : actualPeriod.value
  const days = Math.max(1, base + patch.period)
  selectPeriod(days)
}

const tableKey = computed(() => `${user.value?.id || ''}:${actualPeriod.value}:${refreshKey.value}`)
</script>

<template>
  <div>
    <div v-if="fetchError && !tweets.length && !busy" class="p-3">
      <EmptyState :title="fetchError" description="X may be rate limiting requests. Wait a moment, then try again.">
        <button type="button" class="btn-secondary h-7 px-2.5 text-xs mt-4" @click="retryFetch"><AppIcon name="refresh" :size="13" /> Retry</button>
      </EmptyState>
    </div>

    <template v-else-if="!tweets.length && busy">
      <div class="flex items-center gap-2 h-10 px-3 border-b animate-pulse">
        <div class="h-7 w-[210px] rounded-lg bg-muted" />
      </div>
      <div class="flex flex-row items-center gap-2 px-3 h-8 text-xs text-muted-foreground">
        <AppIcon name="refresh" :size="13" class="animate-spin text-emerald-500" />
        Loading posts from X…
      </div>
    </template>

    <WelcomeScreen v-else-if="!signedIn && !visibleTweets.length && !busy" :screen-name="handle" embedded />

    <template v-else-if="visibleTweets.length">
      <div v-if="!signedIn && handle" class="flex flex-col gap-2 px-3 py-2.5 border-b bg-muted/30">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-zinc-700 dark:text-white/80 truncate">Not logged in to X</span>
          <span class="text-[11px] text-muted-foreground truncate">Log in for full timeline scan</span>
        </div>
        <div class="flex items-center gap-1.5">
          <a :href="`${SITE_URL}/u/${encodeURIComponent(handle)}`" target="_blank" rel="noreferrer" class="btn-primary h-7 flex-1 px-2.5 rounded-lg text-xs truncate">
            <AppIcon name="chart" :size="13" /><span class="truncate">View @{{ handle }} on {{ SITE_URL }} ↗</span>
          </a>
          <a href="https://x.com/i/flow/login" class="btn-secondary h-7 px-2.5 rounded-lg text-xs shrink-0">Log in</a>
        </div>
      </div>

      <div v-if="showReview" class="mx-3 my-2 flex flex-col gap-2 rounded-lg border bg-muted/30 px-3 py-2.5">
        <p class="text-light text-xs leading-5">MagicSync is free. If the outlier list helped, a short review helps other people find it.</p>
        <div class="flex flex-wrap items-center gap-1.5">
          <a href="https://chromewebstore.google.com/detail/magicsyncdotdev/reviews" target="_blank" rel="noreferrer" class="btn-primary h-7 px-2.5 text-xs">Review on the Chrome Web Store</a>
          <button type="button" class="btn-secondary h-7 px-2.5 text-xs" @click="shareOnX(reviewPrompt())">Post on X</button>
          <button type="button" class="btn-secondary h-7 px-2.5 text-xs" @click="dismissReview">Not now</button>
        </div>
      </div>

      <div v-if="fetchError" class="flex flex-row items-center gap-2.5 mx-3 my-2 pl-3 pr-1.5 py-1.5 rounded-lg border bg-muted/30 text-xs">
        <AppIcon name="error" :size="14" class="text-rose-500 shrink-0" />
        <span class="text-light flex-1">{{ fetchError }}</span>
        <button type="button" class="btn-secondary h-7 px-2.5 text-xs shrink-0" @click="retryFetch"><AppIcon name="refresh" :size="13" /> Retry</button>
      </div>

      <PostTable
        :key="tableKey"
        :data="visibleTweets"
        :baseline-tweets="filtered"
        :user="user"
        :type="selectedType"
        :label="selectedType"
        :on-setting-change="signedIn ? changePeriodForOffset : undefined"
        class="h-full w-full"
      >
        <template #title>
          <div class="flex flex-row items-center gap-1 min-w-0">
            <div class="inline-flex items-center gap-1.5 p-0.5 rounded-lg bg-muted">
              <button
                v-for="option in typeOptions"
                :key="option.value"
                type="button"
                class="inline-flex items-center justify-center gap-1.5 rounded-md h-6 px-2.5 text-xs font-medium transition-colors"
                :class="selectedType === option.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'"
                @click="selectedType = option.value"
              >
                {{ option.label }}<span class="text-[10.5px] tabular-nums opacity-50">{{ option.count }}</span>
              </button>
            </div>
            <RefreshButton v-if="signedIn && (user?.uid || user?.id)" :target-user-id="user!.uid || user!.id" :icon-size="15" />
            <span
              v-if="partial"
              class="inline-flex items-center gap-1 h-5 px-1.5 rounded-md whitespace-nowrap text-[10.5px] font-medium text-zinc-500 bg-zinc-950/5 ring-1 ring-inset ring-zinc-950/10 dark:text-zinc-400 dark:bg-white/5 dark:ring-white/10"
              title="X limits how many posts can be loaded at once. Refresh later to load the rest."
            >
              <span class="h-1.5 w-1.5 rounded-full border border-current border-dashed" />Partial
            </span>
          </div>
        </template>
      </PostTable>
    </template>

    <EmptyState v-else :icon="'search'" :title="`No ${selectedType === 'all' ? 'posts' : selectedType} in this range`" description="Pick a longer timeframe from the header, or switch post type." />
  </div>
</template>
