<script setup lang="ts">
import {SelectValue, type SelectValueProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <SelectValue v-bind="$attrs">
    <slot />
  </SelectValue>
</template>
