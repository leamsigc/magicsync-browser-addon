<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  type DropdownMenuContentProps
} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({align: { default: 'end' }, sideOffset: { default: 4 }})
</script>

<template>
  <DropdownMenuPortal>
    <DropdownMenuContent
      v-bind="$attrs"
      :class="
        cn(
          'z-[10000] min-w-[8rem] overflow-hidden rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg animate-popover-in',
          $attrs.class
        )
      "
    >
      <slot />
    </DropdownMenuContent>
  </DropdownMenuPortal>
</template>
