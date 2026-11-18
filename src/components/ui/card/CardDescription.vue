<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <p :class="cn('text-sm text-muted-foreground', $attrs.class)">
    <slot />
  </p>
</template>
