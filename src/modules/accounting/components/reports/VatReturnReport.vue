<script setup lang="ts">
import type { VatReturn } from '../../api'
import { Info } from 'lucide-vue-next'
import { useBooks } from '../../shared'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'

/** The VAT return: output VAT on sales against input VAT on purchases. */
defineProps<{ vat: VatReturn }>()

const { t } = useI18n()
const { amount } = useBooks()
</script>

<template>
  <div class="mb-4 flex items-start gap-2 rounded-lg bg-info-soft p-3 text-sm text-info">
    <Info class="mt-0.5 size-4 shrink-0" />
    <span>{{ t('accounting.reports.vat_hint') }}</span>
  </div>
  <AppCard :padded="false">
    <table class="w-full text-sm">
      <thead class="border-b border-line text-xs text-ink-soft">
        <tr>
          <th class="px-4 py-3 text-start font-medium" />
          <th class="px-4 py-3 text-end font-medium">{{ t('accounting.reports.vat_amount') }}</th>
          <th class="px-4 py-3 text-end font-medium">{{ t('accounting.vat') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-line">
        <tr class="bg-surface-muted/60 text-xs font-semibold text-ink-soft uppercase">
          <td colspan="3" class="px-4 py-2">{{ t('accounting.reports.vat_sales') }}</td>
        </tr>
        <tr>
          <td class="px-4 py-2.5">1. {{ t('accounting.reports.vat_standard_sales') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.sales_standard) }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.sales_standard_vat) }}</td>
        </tr>
        <tr>
          <td class="px-4 py-2.5">4. {{ t('accounting.reports.vat_zero_sales') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.sales_zero) }}</td>
          <td class="px-4 py-2.5 text-end text-muted">—</td>
        </tr>
        <tr class="font-semibold">
          <td class="px-4 py-2.5">6. {{ t('accounting.reports.vat_total_sales') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.sales_total) }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.sales_standard_vat) }}</td>
        </tr>
        <tr class="bg-surface-muted/60 text-xs font-semibold text-ink-soft uppercase">
          <td colspan="3" class="px-4 py-2">{{ t('accounting.reports.vat_purchases') }}</td>
        </tr>
        <tr>
          <td class="px-4 py-2.5">7. {{ t('accounting.reports.vat_standard_purchases') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.purchases_standard) }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.purchases_standard_vat) }}</td>
        </tr>
        <tr>
          <td class="px-4 py-2.5">10. {{ t('accounting.reports.vat_zero_purchases') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.purchases_zero) }}</td>
          <td class="px-4 py-2.5 text-end text-muted">—</td>
        </tr>
        <tr>
          <td class="px-4 py-2.5">11. {{ t('accounting.reports.vat_exempt_purchases') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.purchases_exempt ?? 0) }}</td>
          <td class="px-4 py-2.5 text-end text-muted">—</td>
        </tr>
        <tr class="font-semibold">
          <td class="px-4 py-2.5">12. {{ t('accounting.reports.vat_total_purchases') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.purchases_total) }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(vat.purchases_standard_vat) }}</td>
        </tr>
      </tbody>
      <tfoot class="border-t-2 border-ink">
        <tr class="text-base font-bold">
          <td class="px-4 py-3">15. {{ t('accounting.reports.vat_net') }}</td>
          <td />
          <td class="px-4 py-3 text-end tabular-nums" :class="Number(vat.net_vat) < 0 ? 'text-success' : ''">
            {{ amount(vat.net_vat) }}
          </td>
        </tr>
      </tfoot>
    </table>
  </AppCard>
</template>
