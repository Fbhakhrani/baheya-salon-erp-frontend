<script setup lang="ts">
defineProps<{ label: string; value: string | number; hint?: string; tone?: 'danger' | 'warning' | 'success' }>()
</script>

<template>
  <div class="rounded-(--radius-card) bg-surface p-4 shadow-(--shadow-card)">
    <p class="text-xs font-medium text-muted">{{ label }}</p>
    <p
      class="mt-1 text-2xl font-semibold tabular-nums"
      :class="{
        'text-danger': tone === 'danger',
        'text-warning': tone === 'warning',
        'text-success': tone === 'success',
        'text-ink': !tone,
      }"
    >
      {{ value }}
    </p>
    <p v-if="hint" class="mt-0.5 text-xs text-muted">{{ hint }}</p>
  </div>
</template>
