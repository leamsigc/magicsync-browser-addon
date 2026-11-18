<script setup lang="ts">
defineProps<{
  options: Array<{value: string; label: string; count: number}>
  modelValue: string
}>()

defineEmits<{'update:modelValue': [value: string]}>()
</script>

<template>
  <div class="inline-flex items-center gap-1.5 p-0.5 rounded-lg bg-muted">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="inline-flex items-center justify-center gap-1.5 rounded-md h-6 px-2.5 text-xs font-medium transition-colors"
      :class="modelValue === option.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'"
      @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}<span class="text-[10.5px] tabular-nums opacity-50">{{ option.count }}</span>
    </button>
  </div>
</template>
