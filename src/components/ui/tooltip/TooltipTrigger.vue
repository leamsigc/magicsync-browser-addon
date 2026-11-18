<script setup lang="ts">
import {TooltipTrigger, type TooltipTriggerProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <TooltipTrigger v-bind="$attrs">
    <slot />
  </TooltipTrigger>
</template>
