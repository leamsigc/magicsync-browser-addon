<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {
  SelectContent,
  SelectPortal,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectViewport,
  type SelectContentProps
} from 'reka-ui'
import {ChevronDown, ChevronUp} from 'lucide-vue-next'
import {cn} from '../../../lib/utils'

const props = defineProps({position: { default: 'popper' }})
</script>

<template>
  <SelectPortal>
    <SelectContent
      v-bind="$attrs"
      :class="
        cn(
          'relative z-[10000] max-h-96 min-w-[8rem] overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg animate-popover-in',
          $attrs.class
        )
      "
    >
      <SelectScrollUpButton class="flex h-6 items-center justify-center text-muted-foreground">
        <ChevronUp class="h-4 w-4" />
      </SelectScrollUpButton>
      <SelectViewport class="p-1">
        <slot />
      </SelectViewport>
      <SelectScrollDownButton class="flex h-6 items-center justify-center text-muted-foreground">
        <ChevronDown class="h-4 w-4" />
      </SelectScrollDownButton>
    </SelectContent>
  </SelectPortal>
</template>
