<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {PopoverContent, PopoverPortal, type PopoverContentProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({align: { default: 'center' }, sideOffset: { default: 4 }})
</script>

<template>
  <PopoverPortal>
    <PopoverContent
      v-bind="$attrs"
      :class="
        cn(
          'z-[10000] w-72 rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg outline-none animate-popover-in',
          $attrs.class
        )
      "
    >
      <slot />
    </PopoverContent>
  </PopoverPortal>
</template>
