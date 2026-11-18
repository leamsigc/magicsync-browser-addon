<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <tr
    :class="
      cn(
        'border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted',
        $attrs.class
      )
    "
  >
    <slot />
  </tr>
</template>
