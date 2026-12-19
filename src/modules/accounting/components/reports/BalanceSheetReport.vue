<script setup lang="ts">
import type { BalanceSheet } from '../../api'
import { ledgerLink } from './links'
import { useBooks } from '../../shared'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'

/** The balance sheet on a date: assets against liabilities and equity. */
const props = defineProps<{ bs: BalanceSheet; date: string }>()

const { t } = useI18n()
const { local, amount } = useBooks()
/** The ledger from the start up to the balance sheet's date. */
const ledgerFor = (accountId: string | undefined) => ledgerLink(accountId, '2000-01-01', props.date)
</script>

<template>
  <div class="mb-4 rounded-lg p-3 text-sm" :class="bs.balanced ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'">
    {{ bs.balanced ? t('accounting.reports.bs_balanced') : t('accounting.reports.bs_unbalanced') }}
  </div>
  <div class="grid gap-4 lg:grid-cols-2">
    <AppCard :title="t('accounting.types.asset')" :padded="false">
      <table class="w-full text-sm">
        <tbody class="divide-y divide-line">
          <tr v-for="r in bs.sections.asset.rows" :key="r.code" :class="r.is_group ? 'font-semibold' : ''">
            <td class="py-2 ps-4" :style="{ paddingInlineStart: `${1 + r.depth * 1.25}rem` }">
              <RouterLink v-if="!r.is_group && ledgerFor(r.account_id)" :to="ledgerFor(r.account_id)!" class="hover:underline">
                {{ local(r.name_en, r.name_ar) }}
              </RouterLink>
              <span v-else>{{ local(r.name_en, r.name_ar) }}</span>
            </td>
            <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.amount) }}</td>
          </tr>
        </tbody>
        <tfoot class="border-t-2 border-ink font-bold">
          <tr>
            <td class="px-4 py-3">{{ t('accounting.reports.total_assets') }}</td>
            <td class="px-4 py-3 text-end tabular-nums">{{ amount(bs.sections.asset.total) }}</td>
          </tr>
        </tfoot>
      </table>
    </AppCard>
    <AppCard :padded="false">
      <table class="w-full text-sm">
        <template v-for="section in ['liability', 'equity'] as const" :key="section">
          <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
            <tr>
              <th class="px-4 py-2.5 text-start" colspan="2">{{ t(`accounting.types.${section}`) }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="r in bs.sections[section].rows" :key="r.code + r.name_en" :class="r.is_group ? 'font-semibold' : ''">
              <td class="py-2" :style="{ paddingInlineStart: `${1 + r.depth * 1.25}rem` }">
                <RouterLink v-if="!r.is_group && ledgerFor(r.account_id)" :to="ledgerFor(r.account_id)!" class="hover:underline">
                  {{ local(r.name_en, r.name_ar) }}
                </RouterLink>
                <span v-else>{{ local(r.name_en, r.name_ar) }}</span>
              </td>
              <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.amount) }}</td>
            </tr>
            <tr class="border-t border-line font-semibold">
              <td class="px-4 py-2.5">{{ t(`accounting.reports.total_${section}`) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(bs.sections[section].total) }}</td>
            </tr>
          </tbody>
        </template>
        <tfoot class="border-t-2 border-ink font-bold">
          <tr>
            <td class="px-4 py-3">{{ t('accounting.reports.total_le') }}</td>
            <td class="px-4 py-3 text-end tabular-nums">{{ amount(bs.liabilities_and_equity) }}</td>
          </tr>
        </tfoot>
      </table>
    </AppCard>
  </div>
</template>
