<script setup lang="ts">
import type { ProfitLoss, Tree } from '../../api'
import { ledgerLink } from './links'
import { useBooks } from '../../shared'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'

/** The profit and loss: income, cost of sales and expenses, against the period before when asked. */
const props = defineProps<{ pl: ProfitLoss; from: string; to: string }>()

const { t } = useI18n()
const { local, amount } = useBooks()
const rowsOf = (tree: Tree) => tree.rows
const ledgerFor = (accountId: string | undefined) => ledgerLink(accountId, props.from, props.to)
</script>

<template>
  <div class="mb-4 grid gap-4 sm:grid-cols-4">
    <AppCard v-for="k in ['income', 'cost_of_sales', 'gross_profit', 'profit'] as const" :key="k">
      <p class="text-xs text-ink-soft">{{ t(`accounting.pl.${k}`) }}</p>
      <p class="mt-1 text-xl font-semibold tabular-nums" :class="k === 'profit' && Number(pl.profit) < 0 ? 'text-danger' : ''">
        {{ amount(pl[k]) }}
      </p>
      <p v-if="pl.compare" class="mt-1 text-xs text-muted">{{ t('accounting.reports.before') }}: {{ amount(pl.compare[k]) }}</p>
    </AppCard>
  </div>
  <AppCard :padded="false">
    <table class="w-full text-sm">
      <template v-for="section in ['income', 'expense'] as const" :key="section">
        <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          <tr>
            <th class="px-4 py-2.5 text-start" colspan="2">{{ t(`accounting.types.${section}`) }}</th>
            <th v-if="pl.compare" class="px-4 py-2.5 text-end">{{ t('accounting.reports.before') }}</th>
            <th class="px-4 py-2.5 text-end">{{ t('accounting.amount') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="r in rowsOf(pl.sections[section])" :key="r.code + r.name_en" :class="r.is_group ? 'font-semibold' : ''">
            <td class="w-24 px-4 py-2 font-mono text-xs text-ink-soft">{{ r.code }}</td>
            <td class="py-2" :style="{ paddingInlineStart: `${r.depth * 1.25}rem` }">
              <RouterLink v-if="!r.is_group && ledgerFor(r.account_id)" :to="ledgerFor(r.account_id)!" class="hover:underline">
                {{ local(r.name_en, r.name_ar) }}
              </RouterLink>
              <span v-else>{{ local(r.name_en, r.name_ar) }}</span>
            </td>
            <td v-if="pl.compare" class="px-4 py-2 text-end text-muted tabular-nums">
              {{ amount(pl.compare.sections[section].rows.find((c) => c.code === r.code)?.amount ?? 0, true) }}
            </td>
            <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.amount) }}</td>
          </tr>
          <tr class="border-t-2 border-line font-semibold">
            <td colspan="2" class="px-4 py-2.5">{{ t(section === 'income' ? 'accounting.pl.income' : 'accounting.pl.expenses') }}</td>
            <td v-if="pl.compare" class="px-4 py-2.5 text-end text-muted tabular-nums">
              {{ amount(pl.compare.sections[section].total) }}
            </td>
            <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(pl.sections[section].total) }}</td>
          </tr>
        </tbody>
      </template>
      <tfoot class="border-t-2 border-ink">
        <tr class="text-base font-bold">
          <td colspan="2" class="px-4 py-3">{{ t('accounting.pl.profit') }}</td>
          <td v-if="pl.compare" class="px-4 py-3 text-end text-muted tabular-nums">{{ amount(pl.compare.profit) }}</td>
          <td class="px-4 py-3 text-end tabular-nums" :class="Number(pl.profit) < 0 ? 'text-danger' : 'text-success'">
            {{ amount(pl.profit) }}
          </td>
        </tr>
      </tfoot>
    </table>
  </AppCard>
</template>
