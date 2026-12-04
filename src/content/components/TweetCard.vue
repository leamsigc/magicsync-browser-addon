<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import AppIcon from './AppIcon.vue'
import DropdownMenu from '../../components/ui/dropdown-menu/DropdownMenu.vue'
import DropdownMenuContent from '../../components/ui/dropdown-menu/DropdownMenuContent.vue'
import DropdownMenuItem from '../../components/ui/dropdown-menu/DropdownMenuItem.vue'
import DropdownMenuTrigger from '../../components/ui/dropdown-menu/DropdownMenuTrigger.vue'
import {formatCount, relativeTime, parseTweetText, unescapeHtml, isRetweet, postUrl} from '../lib/format'
import {getPlainText} from '../lib/format'
import {getOutlier, tierClass} from '../lib/analytics'
import {getStatsHistory} from '../lib/db'
import {detectPlatform} from '../lib/platform'
import {copyToClipboard, markdownForPost, notifyCopied} from '../lib/exports'
import {useToast} from './useToast'
import type {Baseline, Outlier, StatsSnapshot, Tweet, User} from '../lib/types'

const props = withDefaults(defineProps<{
  item: Tweet
  user?: User
  outlier?: Outlier
  baseline?: Baseline
  class?: string
}>(), {})

const toast = useToast()

const author = computed(() => props.user || props.item.author)
const tweet = computed(() => props.item)
const parsed = computed(() => parseTweetText(tweet.value.full_text || '', tweet.value))
const isRepost = computed(() => isRetweet(tweet.value))
const repostedBySelf = computed(() => {
  const name = parsed.value.retweet_to_screen_name
  return isRepost.value && name === author.value?.screen_name
})
const permalink = computed(() => postUrl(tweet.value, author.value?.screen_name))
const media = computed(() => tweet.value.entities?.media || [])
const isVideoMedia = (m: any) => m?.type === 'video' || /\.(mp4|mov)(\?|$)/i.test(m?.media_url_https || m?.media_url || m?.url || '')
const videoMedia = computed(() => media.value.filter(isVideoMedia))
const imageMedia = computed(() => media.value.filter((m) => !isVideoMedia(m)))
const firstMedia = computed(() => media.value[0]?.source_status_id_str)
const quoted = computed(() => {
  const result = tweet.value.quoted_status_result?.result
  return result ? (result.tweet || result) : undefined
})
const quotedUser = computed(() => quoted.value?.core?.user_results?.result)
const quotedLegacy = computed(() => quoted.value?.legacy)
const metrics = computed(() => props.outlier || (props.baseline ? getOutlier(tweet.value, props.baseline) : undefined))

// Historical stats snapshots (recorded on each check).
const history = ref<StatsSnapshot[]>([])
async function loadHistory(): Promise<void> {
  history.value = tweet.value.id ? await getStatsHistory(tweet.value.id) : []
}
onMounted(loadHistory)
watch(() => tweet.value.id, loadHistory)

const historyRows = computed(() => {
  const all = history.value
  return all.map((snapshot, index) => ({
    ts: snapshot.ts,
    views: snapshot.views,
    likes: snapshot.likes,
    bookmarks: snapshot.bookmarks,
    label: new Date(snapshot.ts).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'}),
    deltaViews: index > 0 ? snapshot.views - all[index - 1].views : 0,
  })).slice(-5)
})

function showScore(): boolean {
  return !!metrics.value && metrics.value.score > 0
}

function navigate(href: string): void {
  if (href.startsWith('/')) window.location.href = `https://x.com${href}`
  else window.location.href = href
}

const profileHref = computed(() => author.value?.screen_name
  ? `https://${detectPlatform().id === 'instagram' ? 'www.instagram.com' : 'x.com'}/${author.value.screen_name}`
  : '#')

function openLink(event: MouseEvent): void {
  const anchor = (event.target as HTMLElement)?.closest?.('a')
  if (anchor) {
    event.stopPropagation()
    const href = anchor.getAttribute('href') || ''
    if (href) navigate(href)
    return
  }
  if (!window.getSelection()?.toString().length && permalink.value) navigate(permalink.value)
}

async function copyForAi(): Promise<void> {
  const text = markdownForPost(tweet.value, props.baseline || {medianViews: 0, medianEngagement: 0, medianBookmarks: 0, medianLikeRate: 0.4, sampleSize: 0}, author.value)
  const ok = await copyToClipboard(text)
  if (!ok) {
    toast.error('Couldn\'t copy')
    return
  }
  notifyCopied()
  toast.success('Copied post + metrics for AI')
}

async function copyText(): Promise<void> {
  const ok = await copyToClipboard(tweet.value.full_text || '')
  toast.success(ok ? 'Copied text' : 'Couldn\'t copy')
}
</script>

<template>
  <div :id="`tweet-${tweet.id}`" class="relative">
    <div
      :class="[
        'transition-colors duration-150 ease-out relative p-4 flex flex-row gap-4 items-start hover:bg-accent/40 group/post cursor-pointer',
        repostedBySelf && 'pt-8',
        props.class,
      ]"
      @click="openLink"
    >
      <!-- hover copy menu -->
      <div class="absolute top-5 right-5 z-10 opacity-0 group-hover/post:opacity-100">
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button type="button" class="icon-btn h-7 w-7 rounded-full" aria-label="Copy options" @click.stop>
              <AppIcon name="more" :size="18" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent class="w-[180px]" align="end" @click.stop>
            <DropdownMenuItem @select.prevent="copyForAi">
              <AppIcon name="sparkle" :size="14" variant="Bold" />
              Copy for AI
            </DropdownMenuItem>
            <DropdownMenuItem @select.prevent="copyText">
              <AppIcon name="copy" :size="14" />
              Copy text
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div v-if="isRepost && !repostedBySelf" class="absolute ml-6 top-2 text-sm flex flex-row gap-3 items-center font-medium text-light">
        <AppIcon name="retweet" :size="14" />
        <span>{{ author?.name }} reposted</span>
      </div>

      <div class="flex-1 min-w-0 max-w-full w-full flex flex-col min-h-0">
        <div class="mb-4 relative whitespace-nowrap flex flex-row gap-3">
          <a :href="profileHref" class="block rounded-full overflow-hidden shrink-0" style="height: 40px; width: 40px" @click.prevent.stop="navigate(profileHref)">
            <img
              :src="author?.profile_image_url_https?.replace('normal', '200x200')"
              :alt="author?.name || ''"
              class="w-full h-full object-cover rounded-full outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
            />
          </a>
          <div class="flex flex-col max-w-full">
            <a :href="profileHref" class="font-semibold flex-row gap-0.5 items-center mr-1 truncate inline-block leading-4" @click.prevent.stop="navigate(profileHref)">
              <span class="hover:underline inline-block overflow-hidden text-ellipsis">{{ author?.name }}</span>
              <AppIcon v-if="author?.is_blue_verified" name="check" :size="16" class="text-[#1d9bf0]" />
              <AppIcon v-else-if="author?.verified_type === 'Business'" name="check" :size="16" class="text-amber-500" />
            </a>
            <span class="text-light flex flex-row items-center">
              <a class="hover:underline" href="#" @click.prevent.stop="navigate(profileHref)">@{{ author?.screen_name }}</a>
              <span class="px-1">·</span>
              <a class="hover:underline" href="#" @click.prevent.stop="navigate(permalink)">{{ relativeTime(tweet.created_at, 'MMM DD') }}</a>
              <span
                v-if="showScore()"
                class="ml-1.5 inline-flex items-center gap-0.5 text-xs tabular-nums"
                :class="tierClass(metrics!.tier)"
                :title="metrics!.isBoosted
                  ? `Boosted / Paid Reach: ${metrics!.rawViewsFormatted} raw views vs ${metrics!.formatted} organic engagement · ${metrics!.likeRate.toFixed(2)}% like rate`
                  : `${metrics!.formatted} organic outlier · ${metrics!.bookmarkRate.toFixed(2)}% save rate`"
              >
                · <AppIcon v-if="metrics!.isBoosted" name="bolt" :size="10" variant="Bold" />{{ metrics!.formatted }}
              </span>
            </span>
          </div>
        </div>

        <p v-if="tweet.in_reply_to_screen_name" class="-mt-1 mb-1">
          <span class="text-light">Replying to</span>
          <a class="text-[#1d9bf0] hover:underline" href="#" @click.prevent.stop="navigate(`/${tweet.in_reply_to_screen_name}/status/${tweet.in_reply_to_status_id_str}`)">@{{ tweet.in_reply_to_screen_name }}</a>
        </p>

        <div v-if="isRepost && !repostedBySelf" class="border rounded-2xl mt-2" :class="media.length > 0 ? 'p-4 pt-2' : ''">
          <a href="#" class="text-light hover:opacity-100 hover:text-[#1d9bf0] px-4 pt-2 text-sm flex flex-row items-center font-medium" @click.prevent.stop="navigate(firstMedia ? `/${parsed.retweet_to_screen_name}/status/${firstMedia}` : permalink)">
            <AppIcon name="retweet" :size="14" class="mr-2" />
            Reposted {{ tweet.full_text.substring(3, tweet.full_text.indexOf(': ')) }}
          </a>
          <p v-if="parsed.contentHTML" class="whitespace-pre-wrap wrap-break-word" v-html="parsed.contentHTML" />
          <div v-if="media.length > 0" class="relative flex-1 overflow-hidden" :class="[media.length > 1 ? 'grid grid-cols-2 gap-1' : '', tweet.is_quote_status && !tweet.quoted_status_result?.result ? 'rounded-b-2xl border-t' : 'mt-4 rounded-2xl border']">
            <img v-for="(entry, index) in media" :key="entry.id_str || entry.media_key || index" :src="entry.media_url_https || entry.media_url || entry.url" class="max-w-full w-full object-cover max-h-[340px]" />
          </div>
          <div v-if="quotedLegacy && quotedUser" class="mt-3 rounded-xl border p-3 text-[13px] leading-5">
            <div class="flex items-center gap-1.5 mb-1">
              <span class="font-semibold truncate">{{ quotedUser.legacy?.name || quotedUser.core?.name }}</span>
              <span class="text-light">@{{ quotedUser.legacy?.screen_name || quotedUser.core?.screen_name }}</span>
            </div>
            <p class="whitespace-pre-wrap line-clamp-4 text-zinc-600 dark:text-white/65">{{ unescapeHtml(quotedLegacy.full_text) }}</p>
          </div>
        </div>

        <template v-else>
          <p v-if="parsed.contentHTML" class="whitespace-pre-wrap wrap-break-word" v-html="parsed.contentHTML" />
          <div v-if="media.length > 0" class="relative flex-1 overflow-hidden" :class="[media.length > 1 ? 'grid grid-cols-2 gap-1' : '', tweet.is_quote_status && !tweet.quoted_status_result?.result ? 'rounded-b-2xl border-t' : 'mt-4 rounded-2xl border']">
            <video v-for="entry in videoMedia" :key="entry.id_str || entry.media_key" :poster="entry.media_url || entry.media_url_https" controls class="w-full rounded-inherit">
              <source :src="entry.media_url_https || entry.media_url || entry.url" />
            </video>
            <img v-for="(entry, index) in imageMedia" :key="entry.id_str || entry.media_key || index" :src="entry.media_url_https || entry.media_url || entry.url" class="max-w-full w-full object-cover max-h-[340px]" />
          </div>
          <div v-if="quotedLegacy && quotedUser" class="mt-3 rounded-xl border p-3 text-[13px] leading-5">
            <div class="flex items-center gap-1.5 mb-1">
              <span class="font-semibold truncate">{{ quotedUser.legacy?.name || quotedUser.core?.name }}</span>
              <span class="text-light">@{{ quotedUser.legacy?.screen_name || quotedUser.core?.screen_name }}</span>
            </div>
            <p class="whitespace-pre-wrap line-clamp-4 text-zinc-600 dark:text-white/65">{{ unescapeHtml(quotedLegacy.full_text) }}</p>
          </div>
        </template>

        <div class="flex flex-row justify-between mt-4 text-[13px] leading-5 text-[#536471] dark:text-[#71767b] tabular-nums" @click.stop>
          <span class="flex flex-row gap-1 items-center"><AppIcon name="reply" :size="18" /><span>{{ formatCount(tweet.reply_count || 0) }}</span></span>
          <span class="flex flex-row gap-1 items-center"><AppIcon name="retweet" :size="18" /><span>{{ formatCount((tweet.retweet_count || 0) + (tweet.quote_count || 0) + (isRepost ? 1 : 0)) }}</span></span>
          <span class="flex flex-row gap-1 items-center"><AppIcon name="like" :size="18" /><span>{{ formatCount(tweet.favorite_count || 0) }}</span></span>
          <span class="flex flex-row gap-1 items-center"><AppIcon name="bookmark" :size="18" /><span>{{ formatCount(tweet.bookmark_count || 0) }}</span></span>
          <span class="flex flex-row gap-1 items-center"><AppIcon name="views" :size="18" /><span>{{ formatCount(tweet.view_count || 0) }}</span></span>
        </div>

        <div v-if="historyRows.length > 1" class="mt-3 rounded-lg border bg-muted/30 p-2.5 text-[11px]">
          <div class="flex items-center justify-between mb-1.5">
            <span class="font-medium">Stats over time</span>
            <span class="text-light tabular-nums">{{ history.length }} checks</span>
          </div>
          <div class="flex flex-col gap-1">
            <div v-for="row in historyRows" :key="row.ts" class="flex items-center justify-between gap-2 tabular-nums">
              <span class="text-light">{{ row.label }}</span>
              <span>
                {{ formatCount(row.views) }} views
                <span v-if="row.deltaViews" class="ml-1 text-emerald-600 dark:text-emerald-400">+{{ formatCount(row.deltaViews) }}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
