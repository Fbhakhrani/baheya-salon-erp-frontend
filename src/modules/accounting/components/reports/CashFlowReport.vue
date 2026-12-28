<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import type { CashFlow } from '../../api'
import { useBooks } from '../../shared'
import { ledgerLink } from './links'

/** The cash flow statement (indirect method): where the period's cash came from and went. */
const props = defineProps<{ cf: CashFlow; from: string; to: string }>()

const { t } = useI18n()
const { local, amount } = useBooks()
const ledgerFor = (accountId: string | null) => (accountId ? ledgerLink(accountId, props.from, props.to) : null)
const sections = ['operating', 'investing', 'financing'] as const
</script>

<template>
  <div v-if="Number(cf.unexplained) !== 0" class="mb-4 rounded-lg bg-danger-soft p-3 text-sm text-danger" data-test="cash-flow-unexplained">
    {{ t('accounting.reports.cf_unexplained', { amount: amount(cf.unexplained) }) }}
  </div>
  <AppCard :padded="false">
    <table class="w-full text-sm">
      <template v-for="section in sections" :key="section">
        <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          <tr>
            <th class="px-4 py-2.5 text-start" colspan="2">{{ t(`accounting.reports.cf_${section}`) }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <template v-if="section === 'operating'">
            <tr>
              <td class="px-4 py-2">{{ t('accounting.reports.cf_profit') }}</td>
              <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(cf.profit) }}</td>
            </tr>
            <tr v-if="Number(cf.depreciation) !== 0">
              <td class="px-4 py-2">{{ t('accounting.reports.cf_depreciation') }}</td>
              <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(cf.depreciation) }}</td>
            </tr>
          </template>
          <tr v-for="line in cf[section].lines" :key="line.code">
            <td class="px-4 py-2">
              <RouterLink v-if="ledgerFor(line.account_id)" :to="ledgerFor(line.account_id)!" class="hover:underline">
                <span class="text-ink-soft tabular-nums">{{ line.code }}</span> {{ local(line.name_en, line.name_ar) }}
              </RouterLink>
            </td>
            <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(line.amount) }}</td>
          </tr>
          <tr v-if="section !== 'operating' && !cf[section].lines.length">
            <td class="px-4 py-2 text-ink-soft" colspan="2">{{ t('accounting.reports.cf_none') }}</td>
          </tr>
          <tr class="border-t border-line font-semibold">
            <td class="px-4 py-2.5">{{ t(`accounting.reports.cf_${section}_total`) }}</td>
            <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(cf[section].total) }}</td>
          </tr>
        </tbody>
      </template>
      <tfoot class="border-t-2 border-ink">
        <tr class="font-bold">
          <td class="px-4 py-2.5">{{ t('accounting.reports.cf_net') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(cf.net_change) }}</td>
        </tr>
        <tr>
          <td class="px-4 py-2">{{ t('accounting.reports.cf_opening') }}</td>
          <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(cf.opening_cash) }}</td>
        </tr>
        <tr class="font-bold">
          <td class="px-4 py-2.5">{{ t('accounting.reports.cf_closing') }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(cf.closing_cash) }}</td>
        </tr>
      </tfoot>
    </table>
  </AppCard>
  <p class="mt-3 text-xs text-ink-soft">
    {{
      t('accounting.reports.cf_hint', {
        accounts: cf.cash_accounts.map((a) => `${a.code} ${local(a.name_en, a.name_ar)}`).join('، '),
      })
    }}
  </p>
</template>
