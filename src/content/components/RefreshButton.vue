<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import AppIcon from './AppIcon.vue'
import DropdownMenu from '../../components/ui/dropdown-menu/DropdownMenu.vue'
import DropdownMenuContent from '../../components/ui/dropdown-menu/DropdownMenuContent.vue'
import DropdownMenuItem from '../../components/ui/dropdown-menu/DropdownMenuItem.vue'
import DropdownMenuLabel from '../../components/ui/dropdown-menu/DropdownMenuLabel.vue'
import DropdownMenuTrigger from '../../components/ui/dropdown-menu/DropdownMenuTrigger.vue'
import {guestTopTweets} from '../lib/api'
import {REFRESH_DATA_EVENT, syncForUser} from '../lib/scan'
import {useToast} from './useToast'

const props = withDefaults(defineProps<{targetUserId: string; class?: string; iconSize?: number}>(), {
  iconSize: 12,
})

const toast = useToast()
const syncing = ref(false)
const open = ref(false)

const options = [
  {label: 'Today', value: 0},
  {label: 'Last 7 days', value: 7},
  {label: 'Last 14 days', value: 14},
  {label: 'Last 30 days', value: 30},
  {label: 'Last 60 days', value: 60},
  {label: 'Last 90 days', value: 90},
  {label: 'Last 180 days', value: 180},
  {label: 'Last 365 days', value: 365},
  {label: 'All time', value: -1},
]

watch(() => props.targetUserId, () => { syncing.value = false })

let stopListener: (() => void) | undefined
function onExternalRefresh(): void {
  syncing.value = false
}
window.addEventListener(REFRESH_DATA_EVENT, onExternalRefresh)
onBeforeUnmount(() => {
  window.removeEventListener(REFRESH_DATA_EVENT, onExternalRefresh)
  stopListener?.()
})

async function refresh(periodDays: number): Promise<void> {
  open.value = false
  if (syncing.value) return
  syncing.value = true
  const now = new Date()
  if (periodDays !== -1) now.setDate(now.getDate() - periodDays)
  now.setHours(0, 0, 0, 0)
  const start = periodDays === -1 ? 0 : now.getTime()
  const id = props.targetUserId

  try {
    const result = await Promise.all([
      syncForUser(id, start, start),
      guestTopTweets(id, true).catch(() => []),
    ]).then(([value]) => value)
    if (result.partial) toast.error('Refreshed part of the range. Try again later for the rest.')
    else toast.success('Data refreshed')
    window.dispatchEvent(new CustomEvent(REFRESH_DATA_EVENT, {detail: {periodDays}}))
  } catch (error) {
    console.error('[RefreshDataButton] Error:', error)
    toast.error('Failed to refresh data')
  } finally {
    syncing.value = false
  }
}

const disabled = computed(() => syncing.value)
</script>

<template>
  <div class="relative" :class="props.class">
    <DropdownMenu v-model:open="open">
      <DropdownMenuTrigger as-child>
        <button
          type="button"
          class="icon-btn"
          :class="syncing && 'cursor-not-allowed text-emerald-500 dark:text-emerald-400'"
          :disabled="disabled"
          title="Refresh data from X"
        >
          <AppIcon name="refresh" :class="syncing ? 'animate-spin' : ''" :size="iconSize" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent class="w-[168px]" align="start">
        <DropdownMenuLabel>Re-sync from X</DropdownMenuLabel>
        <DropdownMenuItem v-for="option in options" :key="option.value" @select.prevent="refresh(option.value)">
          {{ option.label }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
