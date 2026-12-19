<script setup lang="ts">
import { halalas, percentOf, sar } from '@/app/money'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBooks } from '@/modules/accounting/shared'

/**
 * Before-VAT, VAT and total rows for the foot of a lines table. `span` is the number of columns
 * before the amount column; `vat` is the VAT amount, or leave it out and give `rate` (%).
 */
const props = defineProps<{ span: number; subtotal: number; vat?: number; rate?: number; totalLabel: string }>()

const { t } = useI18n()
const { amount } = useBooks()
const vatAmount = computed(() => props.vat ?? sar(percentOf(halalas(props.subtotal), props.rate ?? 0)))
const grand = computed(() => sar(halalas(props.subtotal) + halalas(vatAmount.value)))
</script>

<template>
  <tfoot class="text-sm">
    <tr>
      <td :colspan="span" class="px-5 pt-3 text-end text-muted">{{ t('inventory.total_before_vat') }}</td>
      <td class="px-3 pt-3 text-end tabular-nums">{{ amount(subtotal) }}</td>
    </tr>
    <tr>
      <td :colspan="span" class="px-5 py-1 text-end text-muted">{{ t('purchasing.vat') }}</td>
      <td class="px-3 py-1 text-end tabular-nums">{{ amount(vatAmount) }}</td>
    </tr>
    <tr>
      <td :colspan="span" class="px-5 pb-3 text-end font-semibold">{{ totalLabel }}</td>
      <td class="px-3 pb-3 text-end font-semibold tabular-nums">{{ amount(grand) }}</td>
    </tr>
  </tfoot>
</template>
