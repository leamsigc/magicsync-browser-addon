<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{
  icon?: string
  title: string
  description?: string
}>()
</script>

<template>
  <div class="flex flex-col items-center text-center px-8 py-16 animate-fade-in">
    <div class="flex items-center justify-center h-10 w-10 mb-3 rounded-xl border bg-muted text-muted-foreground">
      <slot name="icon"><AppIcon v-if="icon" :name="icon" :size="18" /></slot>
    </div>
    <h2 class="text-[13px] font-semibold text-balance">{{ title }}</h2>
    <p v-if="description" class="text-footer mt-1 max-w-[260px] text-balance">{{ description }}</p>
    <slot />
  </div>
</template>
