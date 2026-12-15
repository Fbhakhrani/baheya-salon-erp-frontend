<script setup lang="ts">
/** A page that is still loading: the company icon, gently pulsing, in the middle of the page. */
defineProps<{
  /** Fill the whole screen (print pages, which have no layout around them). */
  screen?: boolean
}>()
</script>

<template>
  <div class="grid place-items-center" :class="screen ? 'min-h-screen' : 'py-24'" role="status" aria-live="polite">
    <img src="/brand/baheya-app-icon.svg" alt="" class="animate-page-loader size-12" />
    <span class="sr-only">Loading</span>
  </div>
</template>
