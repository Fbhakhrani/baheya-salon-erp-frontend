<script setup lang="ts">
const model = defineModel<string>({ required: true })
/** A row of mutually exclusive filter buttons (status and the like). */
defineProps<{ options: { value: string; label: string }[] }>()
</script>

<template>
  <div class="inline-flex flex-wrap rounded-lg border border-line p-0.5 text-sm" role="group">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      class="rounded-md px-3 py-1.5"
      :class="model === o.value ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'"
      :aria-pressed="model === o.value"
      @click="model = o.value"
    >
      {{ o.label }}
    </button>
  </div>
</template>
