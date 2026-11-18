<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {DropdownMenuLabel, type DropdownMenuLabelProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <DropdownMenuLabel
    v-bind="$attrs"
    :class="cn('px-2 py-1.5 text-sm font-semibold', $attrs.class)"
  >
    <slot />
  </DropdownMenuLabel>
</template>
