<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <div :class="cn('flex flex-col space-y-1.5 p-6', $attrs.class)">
    <slot />
  </div>
</template>
