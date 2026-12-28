<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import type { InventoryReconciliation } from '../../api'
import { useBooks } from '../../shared'

/** The stock ledger at cost against the Inventory account, by branch, and the documents behind any difference. */
defineProps<{ recon: InventoryReconciliation }>()

const { t } = useI18n()
const format = useFormat()
const { local, amount } = useBooks()
</script>

<template>
  <div
    class="mb-4 rounded-lg p-3 text-sm"
    :class="Number(recon.difference) === 0 ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'"
  >
    {{
      Number(recon.difference) === 0
        ? t('accounting.reports.inv_agrees')
        : t('accounting.reports.inv_differs', { amount: amount(recon.difference), count: recon.documents_count })
    }}
  </div>
  <AppCard :padded="false" class="mb-4">
    <table class="w-full text-sm">
      <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
        <tr>
          <th class="px-4 py-2.5 text-start">{{ t('accounting.branch') }}</th>
          <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.inv_stock') }}</th>
          <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.inv_books') }}</th>
          <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.inv_difference') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-line">
        <tr v-for="b in recon.branches" :key="b.branch_id ?? ''">
          <td class="px-4 py-2">{{ b.branch_id ? local(b.name_en, b.name_ar) : t('accounting.no_branch') }}</td>
          <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(b.stock) }}</td>
          <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(b.books) }}</td>
          <td class="px-4 py-2 text-end tabular-nums" :class="Number(b.difference) ? 'text-danger' : ''" dir="ltr">
            {{ amount(b.difference, true) }}
          </td>
        </tr>
      </tbody>
      <tfoot class="border-t-2 border-ink font-bold">
        <tr>
          <td class="px-4 py-3">{{ t('accounting.total') }}</td>
          <td class="px-4 py-3 text-end tabular-nums" dir="ltr">{{ amount(recon.stock) }}</td>
          <td class="px-4 py-3 text-end tabular-nums" dir="ltr">{{ amount(recon.books) }}</td>
          <td class="px-4 py-3 text-end tabular-nums" dir="ltr">{{ amount(recon.difference, true) }}</td>
        </tr>
      </tfoot>
    </table>
  </AppCard>
  <AppCard v-if="recon.documents.length" :title="t('accounting.reports.inv_documents')" :padded="false">
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          <tr>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.reports.inv_document') }}</th>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.date') }}</th>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.reports.inv_reason') }}</th>
            <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.inv_stock') }}</th>
            <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.inv_books') }}</th>
            <th class="px-4 py-2.5 text-end">{{ t('accounting.reports.inv_difference') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="d in recon.documents" :key="(d.source_id ?? '') + (d.entry_id ?? '')">
            <td class="px-4 py-2">
              <RouterLink
                v-if="d.entry_id"
                :to="{ name: 'accounting.journal', params: { id: d.entry_id } }"
                class="text-primary hover:underline"
              >
                {{ d.entry_code }}
              </RouterLink>
              <bdi v-if="d.reference" :class="d.entry_id ? 'ms-1 text-ink-soft' : ''">{{ d.reference }}</bdi>
              <span v-if="!d.entry_id && !d.reference" class="text-ink-soft">{{ d.kind ?? '—' }}</span>
            </td>
            <td class="px-4 py-2 whitespace-nowrap">{{ d.date ? format.date(d.date) : '' }}</td>
            <td class="px-4 py-2 text-xs">{{ t(`accounting.reports.inv_reason_${d.reason}`) }}</td>
            <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(d.stock) }}</td>
            <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(d.books) }}</td>
            <td class="px-4 py-2 text-end font-semibold tabular-nums" dir="ltr">{{ amount(d.difference) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="recon.documents_count > recon.documents.length" class="border-t border-line p-3 text-xs text-ink-soft">
      {{ t('accounting.reports.inv_more', { shown: recon.documents.length, count: recon.documents_count }) }}
    </p>
  </AppCard>
  <p class="mt-3 text-xs text-ink-soft">{{ t('accounting.reports.inv_hint') }}</p>
</template>
