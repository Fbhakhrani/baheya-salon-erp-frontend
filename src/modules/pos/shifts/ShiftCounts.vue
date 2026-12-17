<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import { useFormat } from '@/composables/useFormat'
import type { CashShift } from './api'

/** The register closing, by way of paying: what the system expected, what was counted, the difference. */
defineProps<{ shift: CashShift }>()
const { t } = useI18n()
const format = useFormat()
const signed = (v: string): string => (Number(v) > 0 ? '+' : Number(v) < 0 ? '−' : '') + format.money(Math.abs(Number(v)))
const tone = { pending: 'warning', approved: 'success', flagged: 'danger' } as const
</script>

<template>
  <div class="text-sm">
    <div class="mb-2 flex items-center justify-between gap-2">
      <p class="text-xs font-semibold tracking-wide text-subtle uppercase">{{ t('shifts.closing_by_method') }}</p>
      <AppBadge v-if="shift.review_status" :tone="tone[shift.review_status]">{{ t(`shifts.reviews.${shift.review_status}`) }}</AppBadge>
    </div>
    <div class="overflow-x-auto rounded-lg border border-line">
      <table class="w-full">
        <thead class="bg-surface-muted text-xs text-muted">
          <tr>
            <th class="px-3 py-2 text-start font-medium">{{ t('shifts.method') }}</th>
            <th class="px-3 py-2 text-end font-medium">{{ t('shifts.expected') }}</th>
            <th class="px-3 py-2 text-end font-medium">{{ t('shifts.counted') }}</th>
            <th class="px-3 py-2 text-end font-medium">{{ t('shifts.difference') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="(c, method) in shift.counts" :key="method">
            <td class="px-3 py-2">
              {{ t(`pos.methods.${method}`) }}
              <span v-if="c.reference" class="block font-mono text-[11px] text-subtle" dir="ltr">{{ c.reference }}</span>
            </td>
            <td class="px-3 py-2 text-end tabular-nums" dir="ltr">{{ format.money(c.expected) }}</td>
            <td class="px-3 py-2 text-end tabular-nums" dir="ltr">{{ format.money(c.counted) }}</td>
            <td
              class="px-3 py-2 text-end font-medium tabular-nums"
              dir="ltr"
              :class="Number(c.difference) < 0 ? 'text-danger' : Number(c.difference) > 0 ? 'text-warning' : 'text-success'"
            >
              {{ signed(c.difference) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="shift.notes" class="mt-2 text-xs text-ink-soft">“{{ shift.notes }}”</p>
    <p v-if="shift.reviewed_by" class="mt-1 text-xs text-muted">
      {{ t(`shifts.reviewed_${shift.review_status === 'flagged' ? 'flagged' : 'approved'}`, { name: shift.reviewed_by.name }) }}
      <template v-if="shift.review_note"> — “{{ shift.review_note }}”</template>
    </p>
  </div>
</template>
