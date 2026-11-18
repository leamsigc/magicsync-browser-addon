<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <div :class="cn('animate-pulse rounded-md bg-muted', $attrs.class)" />
</template>
