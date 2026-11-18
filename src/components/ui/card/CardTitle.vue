<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <div :class="cn('font-semibold leading-none tracking-tight', $attrs.class)">
    <slot />
  </div>
</template>
