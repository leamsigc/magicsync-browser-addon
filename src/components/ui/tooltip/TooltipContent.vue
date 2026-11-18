<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {TooltipContent, TooltipPortal, type TooltipContentProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({sideOffset: { default: 4 }})
</script>

<template>
  <TooltipPortal>
    <TooltipContent
      v-bind="$attrs"
      :class="
        cn(
          'z-[10000] max-w-xs rounded-md border bg-popover px-3 py-1.5 text-xs text-popover-foreground shadow-md animate-fade-in',
          $attrs.class
        )
      "
    >
      <slot />
    </TooltipContent>
  </TooltipPortal>
</template>
