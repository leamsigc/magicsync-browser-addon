<script setup lang="ts">
import {SelectRoot, type SelectRootProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <SelectRoot v-bind="$attrs">
    <slot />
  </SelectRoot>
</template>
