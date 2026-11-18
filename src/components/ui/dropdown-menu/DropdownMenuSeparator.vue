<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {DropdownMenuSeparator, type DropdownMenuSeparatorProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <DropdownMenuSeparator
    v-bind="$attrs"
    :class="cn('-mx-1 my-1 h-px bg-border', $attrs.class)"
  />
</template>
