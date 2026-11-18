<script setup lang="ts">
import {PopoverRoot, type PopoverRootProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <PopoverRoot v-bind="$attrs">
    <slot />
  </PopoverRoot>
</template>
