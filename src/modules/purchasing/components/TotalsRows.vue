<script setup lang="ts">
import { toBase } from '@/modules/accounting/currency'
import { halalas, percentOf, sar } from '@/app/money'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBooks } from '@/modules/accounting/shared'

/**
 * Before-VAT, VAT and total rows for the foot of a lines table. `span` is the number of columns
 * before the amount column; `vat` is the VAT amount, or leave it out and give `rate` (%).
 */
/** `currency`/`exchangeRate`: amounts in another currency also show the total in SAR. */
const props = defineProps<{
  span: number
  subtotal: number
  vat?: number
  rate?: number
  totalLabel: string
  currency?: string
  exchangeRate?: string | number
}>()

const { t } = useI18n()
const { amount } = useBooks()
const vatAmount = computed(() => props.vat ?? sar(percentOf(halalas(props.subtotal), props.rate ?? 0)))
const grand = computed(() => sar(halalas(props.subtotal) + halalas(vatAmount.value)))
const foreign = computed(() => !!props.currency && props.currency !== 'SAR')
const inBase = computed(() => toBase(grand.value, props.exchangeRate))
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
      <td class="px-3 pb-3 text-end font-semibold tabular-nums">
        {{ amount(grand) }}<span v-if="foreign" class="ms-1 text-xs text-muted">{{ currency }}</span>
      </td>
    </tr>
    <tr v-if="foreign">
      <td :colspan="span" class="px-5 pb-3 text-end text-muted">{{ t('currency.in_base', { rate: exchangeRate }) }}</td>
      <td class="px-3 pb-3 text-end tabular-nums text-muted">{{ amount(inBase) }} SAR</td>
    </tr>
  </tfoot>
</template>
