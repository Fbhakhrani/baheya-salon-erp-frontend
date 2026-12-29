<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import type { CashShift } from './api'
import ShiftCounts from './ShiftCounts.vue'

/** What went through a till: sales, refunds, top-ups, each way of paying, and the cash that should be there. */
defineProps<{ shift: CashShift }>()
const { t } = useI18n()
const format = useFormat()
const money = (v: string | number | null | undefined): string => format.money(Number(v ?? 0))
/** An amount taken out of the drawer. */
const minus = (v: string | null): string => (Number(v) > 0 ? `−${money(v)}` : money(0))
</script>

<template>
  <div v-if="shift.totals && shift.blind" class="grid gap-3 text-sm">
    <p class="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">{{ t('shifts.blind_hint') }}</p>
    <dl class="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5">
      <dt class="text-ink-soft">{{ t('shifts.invoices_count') }}</dt>
      <dd class="text-end tabular-nums">{{ shift.totals.invoices }}</dd>
      <dt class="text-ink-soft">{{ t('shifts.refunds_count') }}</dt>
      <dd class="text-end tabular-nums">{{ shift.totals.credit_notes }}</dd>
      <dt class="text-ink-soft">{{ t('shifts.opening_float') }}</dt>
      <dd class="text-end tabular-nums">{{ money(shift.totals.opening_cash) }}</dd>
      <dt class="text-ink-soft">{{ t('shifts.cash_in') }}</dt>
      <dd class="text-end tabular-nums">{{ money(shift.totals.cash_in) }}</dd>
      <dt class="text-ink-soft">{{ t('shifts.cash_out') }}</dt>
      <dd class="text-end tabular-nums">{{ minus(shift.totals.cash_out) }}</dd>
    </dl>
  </div>
  <dl v-else-if="shift.totals" class="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
    <dt class="text-ink-soft">{{ t('shifts.sales', { count: shift.totals.invoices }) }}</dt>
    <dd class="text-end tabular-nums">{{ money(shift.totals.sales) }}</dd>
    <dt class="text-ink-soft">{{ t('shifts.refunds', { count: shift.totals.credit_notes }) }}</dt>
    <dd class="text-end tabular-nums">{{ money(shift.totals.refunds) }}</dd>
    <template v-if="Number(shift.totals.prepaid ?? 0) !== 0">
      <dt class="text-ink-soft">{{ t('shifts.prepaid') }}</dt>
      <dd class="text-end tabular-nums">{{ money(shift.totals.prepaid) }}</dd>
    </template>
    <dt class="text-ink-soft">{{ t('shifts.discounts') }}</dt>
    <dd class="text-end tabular-nums">{{ money(shift.totals.discounts) }}</dd>
    <dt class="text-ink-soft">{{ t('shifts.vat') }}</dt>
    <dd class="text-end tabular-nums">{{ money(shift.totals.vat) }}</dd>

    <dt class="col-span-2 mt-3 text-xs font-semibold tracking-wide text-subtle uppercase">{{ t('shifts.by_method') }}</dt>
    <template v-for="(amount, method) in shift.totals.by_method" :key="method">
      <dt class="text-ink-soft">{{ t(`pos.methods.${method}`) }}</dt>
      <dd class="text-end tabular-nums">{{ money(amount) }}</dd>
    </template>

    <dt class="col-span-2 mt-3 text-xs font-semibold tracking-wide text-subtle uppercase">{{ t('shifts.cash') }}</dt>
    <dt class="text-ink-soft">{{ t('shifts.opening_float') }}</dt>
    <dd class="text-end tabular-nums">{{ money(shift.totals.opening_cash) }}</dd>
    <dt class="text-ink-soft">{{ t('shifts.change_given') }}</dt>
    <dd class="text-end tabular-nums">{{ minus(shift.totals.change_given) }}</dd>
    <dt class="text-ink-soft">{{ t('shifts.cash_in') }}</dt>
    <dd class="text-end tabular-nums">{{ money(shift.totals.cash_in) }}</dd>
    <dt class="text-ink-soft">{{ t('shifts.cash_out') }}</dt>
    <dd class="text-end tabular-nums">{{ minus(shift.totals.cash_out) }}</dd>
    <dt class="border-t border-line pt-1.5 font-semibold">{{ t('shifts.expected_cash') }}</dt>
    <dd class="border-t border-line pt-1.5 text-end font-semibold tabular-nums">{{ money(shift.totals.expected_cash) }}</dd>
    <template v-if="shift.status === 'closed'">
      <dt class="text-ink-soft">{{ t('shifts.counted_cash') }}</dt>
      <dd class="text-end tabular-nums">{{ money(shift.counted_cash) }}</dd>
      <dt class="font-semibold">{{ t('shifts.difference') }}</dt>
      <dd
        class="text-end font-semibold tabular-nums"
        :class="Number(shift.difference) < 0 ? 'text-danger' : Number(shift.difference) > 0 ? 'text-warning' : 'text-success'"
      >
        {{ Number(shift.difference) < 0 ? '−' : Number(shift.difference) > 0 ? '+' : '' }}{{ money(Math.abs(Number(shift.difference))) }}
      </dd>
    </template>
  </dl>
  <ShiftCounts v-if="shift.counts" :shift="shift" class="mt-4" />
</template>
