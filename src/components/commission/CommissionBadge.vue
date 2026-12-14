<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import type { CommissionRate } from '@/types/api'
import { formatCommission } from './format'

/** A commission rate with where it comes from: staff, service or the business default. */
defineProps<{ rate: CommissionRate; strike?: boolean }>()

const { t } = useI18n()
const format = useFormat()

const tones = {
  staff: 'bg-brand-soft text-brand',
  service: 'bg-info-soft text-info',
  default: 'bg-surface-muted text-muted',
  none: 'bg-warning-soft text-warning',
}
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
    <span v-if="rate.source !== 'none'" class="font-medium" :class="{ 'text-subtle line-through': strike }" dir="ltr">{{
      formatCommission(rate, format.money)
    }}</span>
    <span class="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase" :class="tones[rate.source]">{{
      t(`commission.source.${rate.source}`)
    }}</span>
  </span>
</template>
