<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import type { BillDetail } from '../api'
import { useBooks } from '../shared'

/** What settled a bill (payments and debit notes), or the bills a debit note was set against. */
defineProps<{ bill: BillDetail }>()

const { t } = useI18n()
const format = useFormat()
const { amount } = useBooks()
</script>

<template>
  <AppCard :title="t('purchasing.bills.settled')" :padded="false">
    <table class="w-full text-sm">
      <tbody class="divide-y divide-line">
        <tr v-for="a in bill.allocations ?? []" :key="a.id">
          <td class="px-4 py-2.5">{{ format.date(a.date) }}</td>
          <td class="px-4 py-2.5">
            <template v-if="bill.kind === 'debit_note'">
              {{ t('purchasing.bills.against') }}
              <RouterLink
                :to="{ name: 'accounting.bill', params: { id: a.bill_id } }"
                class="font-mono text-xs text-primary hover:underline"
                >{{ a.bill_code }}</RouterLink
              >
            </template>
            <RouterLink
              v-else-if="a.supplier_payment_id"
              :to="{ name: 'purchasing.payment', params: { id: a.supplier_payment_id } }"
              class="font-mono text-xs text-primary hover:underline"
              >{{ t('purchasing.bills.by_payment', { code: a.payment_code }) }}</RouterLink
            >
            <RouterLink
              v-else-if="a.debit_note_id"
              :to="{ name: 'accounting.bill', params: { id: a.debit_note_id } }"
              class="font-mono text-xs text-primary hover:underline"
              >{{ t('purchasing.bills.by_note', { code: a.debit_note_code }) }}</RouterLink
            >
          </td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.amount) }}</td>
        </tr>
      </tbody>
    </table>
  </AppCard>
</template>
