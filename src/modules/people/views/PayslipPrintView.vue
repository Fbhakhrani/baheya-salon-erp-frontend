<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { useFormat } from '@/composables/useFormat'
import { meApi, payrollApi } from '../api'
import PrintSheet from '../components/PrintSheet.vue'
import type { Payslip } from '../types'
import { usePeople } from '../util'

/** A payslip: earnings, deductions (GOSI, absence, loans) and net pay. `run` is absent for the employee's own copy. */
const props = defineProps<{ id: string; run?: string }>()
const { t, name, month, locale, country } = usePeople()
const format = useFormat()
const slip = ref<Payslip | null>(null)
onMounted(async () => (slip.value = props.run ? await payrollApi.payslip(props.run, props.id) : await meApi.payslip(props.id)))

const label = (line: { label_en: string; label_ar: string }) => (locale.value === 'ar' ? line.label_ar : line.label_en)
const earnings = computed(() => slip.value?.lines?.filter((l) => l.kind === 'earning') ?? [])
const deductions = computed(() => slip.value?.lines?.filter((l) => l.kind === 'deduction') ?? [])
</script>

<template>
  <div v-if="!slip" class="grid min-h-screen place-items-center"><AppSpinner /></div>
  <PrintSheet
    v-else
    :title="`${t('hr.payslip')} — ${month(slip.run?.month)}`"
    :company="slip.company"
    :lang="locale === 'ar' ? 'ar' : 'en'"
  >
    <dl class="mb-6 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
      <div>
        <dt class="text-xs text-muted">{{ t('hr.employee') }}</dt>
        <dd class="font-medium">{{ name(slip.employee) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.employee_no') }}</dt>
        <dd>{{ slip.employee.code }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.id_number') }}</dt>
        <dd dir="ltr" class="text-start">{{ slip.employee.id_number || '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.position') }}</dt>
        <dd>{{ name(slip.employee.position) || '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.branch') }}</dt>
        <dd>{{ name(slip.employee.branch) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.nationality') }}</dt>
        <dd>{{ country(slip.employee.nationality) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.paid_days') }}</dt>
        <dd class="tabular-nums">{{ Number(slip.paid_days) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.payment_date') }}</dt>
        <dd>{{ format.date(slip.run?.payment_date) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.payment_method') }}</dt>
        <dd>
          {{ t(`hr.payment_methods.${slip.employee.payment_method}`)
          }}<span v-if="slip.employee.iban" dir="ltr" class="block font-mono text-[11px]">{{ slip.employee.iban }}</span>
        </dd>
      </div>
    </dl>

    <div class="grid gap-6 sm:grid-cols-2">
      <table class="w-full">
        <thead>
          <tr class="border-b-2 border-ink text-start">
            <th class="py-1.5 text-start">{{ t('hr.earnings') }}</th>
            <th class="text-end">{{ t('hr.amount') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in earnings" :key="line.code + line.label_en" class="border-b border-line">
            <td class="py-1.5">
              {{ label(line) }}<span v-if="line.note" class="block text-[11px] text-muted">{{ line.note }}</span>
            </td>
            <td class="text-end tabular-nums">{{ format.money(line.amount) }}</td>
          </tr>
          <tr class="font-semibold">
            <td class="py-1.5">{{ t('hr.gross') }}</td>
            <td class="text-end tabular-nums">{{ format.money(slip.gross) }}</td>
          </tr>
        </tbody>
      </table>
      <table class="w-full">
        <thead>
          <tr class="border-b-2 border-ink">
            <th class="py-1.5 text-start">{{ t('hr.deductions') }}</th>
            <th class="text-end">{{ t('hr.amount') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in deductions" :key="line.code + line.label_en" class="border-b border-line">
            <td class="py-1.5">
              {{ label(line) }}<span v-if="line.note" class="block text-[11px] text-muted">{{ line.note }}</span>
            </td>
            <td class="text-end tabular-nums">{{ format.money(line.amount) }}</td>
          </tr>
          <tr v-if="!deductions.length">
            <td class="py-1.5 text-muted">—</td>
            <td />
          </tr>
          <tr class="font-semibold">
            <td class="py-1.5">{{ t('hr.deductions_total_label') }}</td>
            <td class="text-end tabular-nums">{{ format.money(slip.deductions) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      class="mt-6 flex items-center justify-between rounded-lg bg-surface-muted px-4 py-3 text-base font-semibold print:border print:border-ink print:bg-white"
    >
      <span>{{ t('hr.net_pay') }}</span><span class="tabular-nums">{{ format.money(slip.net) }}</span>
    </div>
    <p class="mt-4 text-xs text-muted">
      {{
        t('hr.gosi_note', {
          scheme: t(`hr.gosi_schemes.${slip.employee.gosi_scheme}`),
          wage: format.money(slip.gosi_wage),
          employer: format.money(slip.gosi_employer),
        })
      }}
    </p>
  </PrintSheet>
</template>
