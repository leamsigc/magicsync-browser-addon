<script setup lang="ts">
import {SelectGroup, type SelectGroupProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <SelectGroup v-bind="$attrs">
    <slot />
  </SelectGroup>
</template>
