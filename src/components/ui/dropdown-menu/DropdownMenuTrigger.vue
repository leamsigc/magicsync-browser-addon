<script setup lang="ts">
import {DropdownMenuTrigger, type DropdownMenuTriggerProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <DropdownMenuTrigger v-bind="$attrs">
    <slot />
  </DropdownMenuTrigger>
</template>
