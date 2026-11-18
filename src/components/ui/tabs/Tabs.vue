<script setup lang="ts">
import {TabsRoot, type TabsRootProps} from 'reka-ui'

const props = defineProps({})
</script>

<template>
  <TabsRoot v-bind="$attrs">
    <slot />
  </TabsRoot>
</template>
