<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {SelectSeparator, type SelectSeparatorProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <SelectSeparator
    v-bind="$attrs"
    :class="cn('-mx-1 my-1 h-px bg-border', $attrs.class)"
  />
</template>
