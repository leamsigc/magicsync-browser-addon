<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import {SITE_URL} from '../lib/exports'
import {triggerOpenPanel} from '../lib/scan'

const props = defineProps<{handle: string}>()
</script>

<template>
  <div class="xi flex items-center">
    <a
      :href="`${SITE_URL}/u/${encodeURIComponent(props.handle)}`"
      target="_blank"
      rel="noreferrer"
      class="inline-flex items-center h-9 rounded-full border border-[#cfd9de] dark:border-[#536471] bg-transparent text-[13.5px] font-semibold text-[#0f1419] dark:text-[#eff3f4] transition-colors duration-150 select-none gap-1.5 px-3.5 hover:bg-[#0f1419]/5 dark:hover:bg-[#eff3f4]/5"
      data-testid="ms-profile-button"
      :title="`View @${props.handle} on ${SITE_URL}`"
      @click="triggerOpenPanel"
    >
      <AppIcon name="sparkle" :size="16" variant="Bold" class="shrink-0 rounded-[4px]" />
      <span class="whitespace-nowrap">Outliers</span>
      <span class="text-xs text-emerald-600 dark:text-emerald-400">↗</span>
    </a>
  </div>
</template>
