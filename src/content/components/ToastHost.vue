<script setup lang="ts">
import {toasts} from './useToast'
</script>

<template>
  <div class="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2 pointer-events-none">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="animate-popover-in rounded-lg border bg-popover px-3 py-2 text-xs font-medium text-popover-foreground shadow-lg"
      :class="toast.kind === 'error' ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'"
    >
      {{ toast.message }}
    </div>
  </div>
</template>
