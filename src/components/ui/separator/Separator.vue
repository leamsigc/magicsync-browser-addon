<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {Separator, type SeparatorProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({orientation: { default: 'horizontal' }, decorative: { default: true }})
</script>

<template>
  <Separator
    v-bind="$attrs"
    :class="
      cn(
        'shrink-0 bg-border',
        props.orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px',
        $attrs.class
      )
    "
  />
</template>
