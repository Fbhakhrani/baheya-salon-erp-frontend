<script setup lang="ts">
// Boolean props default to false in Vue, so the default has to be stated explicitly.
const { padded = true } = defineProps<{ title?: string; padded?: boolean }>()
</script>

<template>
  <section class="rounded-(--radius-card) bg-surface shadow-(--shadow-card)">
    <header v-if="title || $slots.actions" class="flex flex-wrap items-center justify-between gap-4 border-b border-line px-5 py-4">
      <h2 class="text-base font-semibold text-ink">{{ title }}</h2>
      <div class="flex flex-wrap items-center gap-2"><slot name="actions" /></div>
    </header>
    <div :class="padded ? 'p-5' : ''">
      <slot />
    </div>
  </section>
</template>
