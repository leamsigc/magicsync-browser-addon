<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {SelectLabel, type SelectLabelProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <SelectLabel
    v-bind="$attrs"
    :class="cn('py-1.5 pl-8 pr-2 text-sm font-semibold', $attrs.class)"
  >
    <slot />
  </SelectLabel>
</template>
