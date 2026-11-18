<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <th
    :class="
      cn(
        'h-10 px-2 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0',
        $attrs.class
      )
    "
  >
    <slot />
  </th>
</template>
