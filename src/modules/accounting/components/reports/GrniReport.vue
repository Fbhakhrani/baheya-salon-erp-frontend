<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import type { GrniAging, GrniBucket } from '../../api'
import { useBooks } from '../../shared'

/** Goods received and not yet billed on a date, document by document, by age. */
defineProps<{ grni: GrniAging }>()

const { t } = useI18n()
const format = useFormat()
const { local, amount } = useBooks()
const buckets: GrniBucket[] = ['d30', 'd60', 'd90', 'over90']
type Row = GrniAging['rows'][number]
const link = (r: Row) =>
  r.kind === 'landed_cost'
    ? { name: 'purchasing.landed.show', params: { id: r.id } }
    : { name: 'inventory.operations.show', params: { id: r.id } }
</script>

<template>
  <div class="mb-4 rounded-lg p-3 text-sm" :class="grni.agrees ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'">
    {{
      grni.agrees
        ? t('accounting.reports.aging_agrees', { amount: amount(grni.ledger_balance) })
        : t('accounting.reports.aging_differs', { amount: amount(grni.ledger_balance) })
    }}
  </div>
  <div class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
    <AppCard v-for="b in [...buckets, 'total' as const]" :key="b">
      <p class="text-xs text-ink-soft">{{ t(b === 'total' ? 'accounting.total' : `accounting.reports.grni_${b}`) }}</p>
      <p class="text-lg font-semibold tabular-nums" dir="ltr">{{ amount(grni.totals[b]) }}</p>
    </AppCard>
  </div>
  <AppCard :padded="false">
    <p v-if="!grni.rows.length" class="p-6 text-center text-sm text-ink-soft">{{ t('accounting.reports.grni_none') }}</p>
    <div v-else class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          <tr>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.reports.grni_document') }}</th>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.reports.grni_supplier') }}</th>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.date') }}</th>
            <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.grni_days') }}</th>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.reports.grni_billed') }}</th>
            <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.grni_open') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="r in grni.rows" :key="r.id">
            <td class="px-4 py-2">
              <RouterLink :to="link(r)" class="font-medium text-primary hover:underline">{{ r.code }}</RouterLink>
              <span class="ms-1 text-xs text-ink-soft">{{ t(`accounting.reports.grni_kind_${r.kind}`) }}</span>
              <RouterLink
                v-if="r.order_id"
                :to="{ name: 'purchasing.order', params: { id: r.order_id } }"
                class="ms-1 text-xs text-ink-soft hover:underline"
              >
                · {{ r.order_code }}
              </RouterLink>
              <span v-if="r.receipt_code" class="ms-1 text-xs text-ink-soft">· {{ r.receipt_code }}</span>
            </td>
            <td class="px-4 py-2">
              <bdi>{{ local(r.supplier_en, r.supplier_ar) || '—' }}</bdi>
            </td>
            <td class="px-4 py-2 whitespace-nowrap">{{ format.date(r.date) }}</td>
            <td class="px-4 py-2 text-end tabular-nums" :class="r.days > 30 ? 'text-danger' : ''">{{ r.days }}</td>
            <td class="px-4 py-2 text-xs text-ink-soft">{{ r.billed.join(', ') || t('accounting.reports.grni_not_billed') }}</td>
            <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(r.amount) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </AppCard>
  <AppCard v-if="grni.other.length" :title="t('accounting.reports.grni_other')" :padded="false" class="mt-4">
    <table class="w-full text-sm">
      <tbody class="divide-y divide-line">
        <tr v-for="o in grni.other" :key="o.entry_id + o.amount">
          <td class="px-4 py-2">
            <RouterLink :to="{ name: 'accounting.journal', params: { id: o.entry_id } }" class="text-primary hover:underline">{{
              o.code
            }}</RouterLink>
            <span v-if="o.memo" class="text-ink-soft">
              · <bdi>{{ o.memo }}</bdi></span
            >
          </td>
          <td class="px-4 py-2 whitespace-nowrap">{{ format.date(o.date) }}</td>
          <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(o.amount) }}</td>
        </tr>
      </tbody>
    </table>
  </AppCard>
  <p class="mt-3 text-xs text-ink-soft">{{ t('accounting.reports.grni_hint') }}</p>
</template>
