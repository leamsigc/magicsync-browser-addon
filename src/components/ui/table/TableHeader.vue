<script setup lang="ts">
import type {HTMLAttributes} from 'vue'
import {cn} from '../../../lib/utils'

const props = defineProps({})
</script>

<template>
  <thead :class="cn('[&_tr]:border-b', $attrs.class)">
    <slot />
  </thead>
</template>
