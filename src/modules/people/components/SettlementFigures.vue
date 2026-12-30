<script setup lang="ts">
import { computed } from 'vue'
import { useFormat } from '@/composables/useFormat'
import type { Settlement } from '../types'
import { usePeople } from '../util'

/** The end-of-service settlement: what is owed and why (Articles 84-88, 111). */
const props = defineProps<{ settlement: Settlement }>()
const { t } = usePeople()
const format = useFormat()
const s = computed(() => props.settlement)
const num = (v: string | number) => Number(v)

const earnings = computed(() =>
  [
    {
      label: t('hr.eos.award'),
      value: num(s.value.award),
      note: t('hr.eos.award_note', {
        years: num(s.value.service_years).toFixed(2),
        full: format.money(s.value.award_full),
        pct: Math.round(num(s.value.award_fraction) * 100),
        article: s.value.breakdown?.article ?? '84',
      }),
    },
    {
      label: t('hr.eos.leave_pay'),
      value: num(s.value.leave_pay),
      note: t('hr.eos.leave_note', { days: num(s.value.leave_days).toFixed(2) }),
    },
    { label: t('hr.eos.salary_due'), value: num(s.value.salary_due), note: t('hr.eos.salary_note', { days: num(s.value.salary_days) }) },
    {
      label: t('hr.eos.notice_pay'),
      value: num(s.value.notice_pay),
      note: s.value.breakdown?.notice ? t('hr.eos.notice_note', s.value.breakdown.notice) : '',
    },
    {
      label: t('hr.eos.compensation'),
      value: num(s.value.compensation),
      note: num(s.value.compensation) ? t('hr.eos.compensation_note') : '',
    },
    { label: t('hr.eos.other_earnings'), value: num(s.value.other_earnings), note: '' },
  ].filter((row, index) => row.value || index === 0),
)
const deductions = computed(() =>
  [
    { label: t('hr.eos.loans'), value: num(s.value.loans) },
    { label: t('hr.eos.charges'), value: num(s.value.charges ?? 0) },
    { label: t('hr.eos.other_deductions'), value: num(s.value.other_deductions) },
  ].filter((row) => row.value),
)
</script>

<template>
  <div class="text-sm">
    <dl class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div>
        <dt class="text-xs text-muted">{{ t('hr.eos.service') }}</dt>
        <dd class="font-medium tabular-nums">{{ t('hr.eos.years', { n: num(settlement.service_years).toFixed(2) }) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.eos.wage') }}</dt>
        <dd class="font-medium tabular-nums">{{ format.money(settlement.wage) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.eos.last_day') }}</dt>
        <dd class="font-medium">{{ format.date(settlement.last_day) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.eos.reason') }}</dt>
        <dd class="font-medium">{{ t(`hr.reasons.${settlement.reason}`) }}</dd>
      </div>
    </dl>
    <table class="w-full">
      <tbody>
        <tr v-for="row in earnings" :key="row.label" class="border-b border-line">
          <td class="py-2 pe-3">
            <span class="block text-ink">{{ row.label }}</span>
            <span v-if="row.note" class="block text-xs text-muted">{{ row.note }}</span>
          </td>
          <td class="py-2 text-end tabular-nums">{{ format.money(row.value) }}</td>
        </tr>
        <tr v-for="row in deductions" :key="row.label" class="border-b border-line text-danger">
          <td class="py-2 pe-3">{{ row.label }}</td>
          <td class="py-2 text-end tabular-nums">−{{ format.money(row.value) }}</td>
        </tr>
        <tr class="text-base font-semibold">
          <td class="pt-3">{{ t('hr.eos.net') }}</td>
          <td class="pt-3 text-end tabular-nums">{{ format.money(settlement.net) }}</td>
        </tr>
      </tbody>
    </table>
    <p
      v-if="settlement.breakdown?.months_without_payroll"
      class="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning"
      role="alert"
      data-test="months-without-payroll"
    >
      {{ t('hr.eos.months_without_payroll', { n: settlement.breakdown.months_without_payroll }) }}
    </p>
    <p v-if="settlement.breakdown?.excluded_days" class="mt-3 text-xs text-muted">
      {{ t('hr.eos.excluded', { n: settlement.breakdown.excluded_days }) }}
    </p>
  </div>
</template>
