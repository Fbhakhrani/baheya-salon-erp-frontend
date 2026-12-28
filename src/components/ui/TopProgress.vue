<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { computed } from 'vue'
import { pending } from '@/app/http'

/**
 * A thin moving bar across the top of the screen while the app waits on the server. It appears
 * only once a request has taken longer than a moment, so quick answers do not make it flicker.
 */
const waiting = computed(() => pending.value > 0)
const shown = refDebounced(waiting, 250)
const visible = computed(() => waiting.value && shown.value)
</script>

<template>
  <div
    v-show="visible"
    class="pointer-events-none fixed inset-x-0 top-0 z-[100] h-1 overflow-hidden bg-primary/15 print:hidden"
    role="progressbar"
    aria-label="Loading"
    data-test="top-progress"
  >
    <div class="animate-top-progress h-full w-1/3 rounded-full bg-primary" />
  </div>
</template>
