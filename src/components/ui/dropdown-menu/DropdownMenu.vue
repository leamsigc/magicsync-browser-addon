<script setup lang="ts">
import {DropdownMenuRoot, type DropdownMenuRootProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <DropdownMenuRoot v-bind="$attrs">
    <slot />
  </DropdownMenuRoot>
</template>
