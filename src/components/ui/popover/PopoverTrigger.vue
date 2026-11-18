<script setup lang="ts">
import {PopoverTrigger, type PopoverTriggerProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <PopoverTrigger v-bind="$attrs">
    <slot />
  </PopoverTrigger>
</template>
