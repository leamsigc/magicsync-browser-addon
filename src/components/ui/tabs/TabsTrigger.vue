<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {TabsTrigger, type TabsTriggerProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <TabsTrigger
    v-bind="$attrs"
    :class="
      cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow',
        $attrs.class
      )
    "
  >
    <slot />
  </TabsTrigger>
</template>
