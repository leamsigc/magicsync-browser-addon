<script setup lang="ts">
import {TooltipRoot, type TooltipRootProps} from 'reka-ui'

const props = defineProps({delayDuration: { default: 200 }})
</script>

<template>
  <TooltipRoot v-bind="$attrs">
    <slot />
  </TooltipRoot>
</template>
