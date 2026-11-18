<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {DropdownMenuItem, type DropdownMenuItemProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <DropdownMenuItem
    v-bind="$attrs"
    :class="
      cn(
        'relative flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4',
        $attrs.class
      )
    "
  >
    <slot />
  </DropdownMenuItem>
</template>
