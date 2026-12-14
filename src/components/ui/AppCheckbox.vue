<script setup lang="ts">
const model = defineModel<boolean>({ default: false })

defineProps<{ label: string; description?: string; disabled?: boolean }>()
</script>

<template>
  <label class="flex items-start gap-3" :class="disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'">
    <input v-model="model" type="checkbox" :disabled="disabled" class="mt-0.5 size-4 rounded border-line-strong accent-primary" />
    <span class="flex flex-col">
      <span class="text-sm text-ink">{{ label }}</span>
      <span v-if="description" class="text-xs text-muted">{{ description }}</span>
    </span>
  </label>
</template>
