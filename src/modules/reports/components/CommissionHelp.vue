<script setup lang="ts">
import { ChevronDown, Info } from 'lucide-vue-next'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

/** How commission is worked out, beside the staff and commission reports. */
defineProps<{ /** The staff report: a row opens its commission lines. */ canDrill: boolean }>()

const { t } = useI18n()
const helpOpen = ref(true)
const helpPoints = ['services', 'order', 'salary', 'base', 'covered', 'refunds', 'imported', 'detail'] as const
</script>

<template>
  <div class="mb-4 rounded-(--radius-card) border border-info/20 bg-info-soft text-sm">
    <button
      type="button"
      class="flex w-full items-center gap-2 px-4 py-3 text-start font-medium text-info"
      :aria-expanded="helpOpen"
      @click="helpOpen = !helpOpen"
    >
      <Info class="size-4 shrink-0" />
      {{ t('reports.commission_help.title') }}
      <ChevronDown class="ms-auto size-4 transition" :class="helpOpen ? 'rotate-180' : ''" />
    </button>
    <ul v-if="helpOpen" class="list-disc space-y-1.5 px-4 pb-4 ps-10 text-ink-soft">
      <li v-for="point in helpPoints" :key="point">{{ t(`reports.commission_help.${point}`) }}</li>
      <li v-if="canDrill" class="font-medium text-ink">{{ t('reports.drill_staff') }}</li>
    </ul>
  </div>
</template>
