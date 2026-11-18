<script setup lang="ts">
import {TooltipProvider, type TooltipProviderProps} from 'reka-ui'

const props = defineProps({delayDuration: { default: 200 }})
</script>

<template>
  <TooltipProvider v-bind="$attrs">
    <slot />
  </TooltipProvider>
</template>
