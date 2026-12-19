<script setup lang="ts">
import type { TrialBalance } from '../../api'
import { computed } from 'vue'
import { halalas } from '@/app/money'
import { ledgerLink } from './links'
import { useBooks } from '../../shared'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'

/** The trial balance: every account's opening, movement and closing, which must balance. */
const props = defineProps<{ tb: TrialBalance; from: string; to: string }>()

const { t } = useI18n()
const { local, amount } = useBooks()
const ledgerFor = (accountId: string | undefined) => ledgerLink(accountId, props.from, props.to)
const tbBalanced = computed(() => halalas(props.tb.totals.closing_debit) === halalas(props.tb.totals.closing_credit))
</script>

<template>
  <div class="mb-4 rounded-lg p-3 text-sm" :class="tbBalanced ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'">
    {{ tbBalanced ? t('accounting.reports.tb_balanced') : t('accounting.reports.tb_unbalanced') }}
  </div>
  <AppCard :padded="false">
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-line text-xs text-ink-soft">
          <tr>
            <th rowspan="2" class="px-4 py-2 text-start font-medium">{{ t('accounting.account') }}</th>
            <th colspan="2" class="border-s border-line px-4 pt-2 text-center font-medium">{{ t('accounting.reports.opening') }}</th>
            <th colspan="2" class="border-s border-line px-4 pt-2 text-center font-medium">{{ t('accounting.reports.movement') }}</th>
            <th colspan="2" class="border-s border-line px-4 pt-2 text-center font-medium">{{ t('accounting.reports.closing') }}</th>
          </tr>
          <tr>
            <template v-for="g in 3" :key="g">
              <th class="border-s border-line px-4 py-2 text-end font-medium">{{ t('accounting.debit') }}</th>
              <th class="px-4 py-2 text-end font-medium">{{ t('accounting.credit') }}</th>
            </template>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="r in tb.data" :key="r.account_id" class="hover:bg-surface-muted/60">
            <td class="px-4 py-2">
              <RouterLink :to="ledgerFor(r.account_id)!" class="hover:underline">
                <span class="font-mono text-xs text-ink-soft">{{ r.code }}</span> {{ local(r.name_en, r.name_ar) }}
              </RouterLink>
            </td>
            <td class="border-s border-line px-4 py-2 text-end tabular-nums">{{ amount(r.opening_debit, true) }}</td>
            <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.opening_credit, true) }}</td>
            <td class="border-s border-line px-4 py-2 text-end tabular-nums">{{ amount(r.debit, true) }}</td>
            <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.credit, true) }}</td>
            <td class="border-s border-line px-4 py-2 text-end font-medium tabular-nums">{{ amount(r.closing_debit, true) }}</td>
            <td class="px-4 py-2 text-end font-medium tabular-nums">{{ amount(r.closing_credit, true) }}</td>
          </tr>
          <tr v-if="!tb.data.length">
            <td colspan="7" class="px-4 py-10 text-center text-ink-soft">{{ t('accounting.reports.nothing') }}</td>
          </tr>
        </tbody>
        <tfoot class="border-t-2 border-ink font-bold">
          <tr>
            <td class="px-4 py-3">{{ t('accounting.total') }}</td>
            <td class="border-s border-line px-4 py-3 text-end tabular-nums">{{ amount(tb.totals.opening_debit) }}</td>
            <td class="px-4 py-3 text-end tabular-nums">{{ amount(tb.totals.opening_credit) }}</td>
            <td class="border-s border-line px-4 py-3 text-end tabular-nums">{{ amount(tb.totals.debit) }}</td>
            <td class="px-4 py-3 text-end tabular-nums">{{ amount(tb.totals.credit) }}</td>
            <td class="border-s border-line px-4 py-3 text-end tabular-nums">{{ amount(tb.totals.closing_debit) }}</td>
            <td class="px-4 py-3 text-end tabular-nums">{{ amount(tb.totals.closing_credit) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </AppCard>
</template>
