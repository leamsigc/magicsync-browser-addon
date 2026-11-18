<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {TabsList, type TabsListProps} from 'reka-ui'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <TabsList
    v-bind="$attrs"
    :class="
      cn(
        'inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground',
        $attrs.class
      )
    "
  >
    <slot />
  </TabsList>
</template>
