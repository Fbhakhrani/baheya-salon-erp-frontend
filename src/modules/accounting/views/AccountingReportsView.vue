<script setup lang="ts">
import { Download, Info, Printer } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import AccountingTabs from '../components/AccountingTabs.vue'
import AccountSelect from '../components/AccountSelect.vue'
import {
  accountingApi,
  type Account,
  type BalanceSheet,
  type LedgerReport,
  type ProfitLoss,
  type Tree,
  type TrialBalance,
  type VatReturn,
} from '../api'
import { iso, monthStart, sourceRoute, today, useBooks } from '../shared'

/** The financial statements, all read from the journal. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const { local, amount } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()

type Report = 'tb' | 'ledger' | 'pl' | 'bs' | 'vat'
const reports: Report[] = ['pl', 'bs', 'tb', 'ledger', 'vat']
const q = route.query
const state = reactive({
  report: (reports.includes(q.report as Report) ? q.report : 'pl') as Report,
  from: String(q.from ?? monthStart()),
  to: String(q.to ?? today()),
  date: String(q.date ?? today()),
  branch_id: String(q.branch_id ?? ''),
  account_id: (q.account_id as string | undefined) ?? null,
  compare: q.compare === '1',
  page: Number(q.page ?? 1),
})

const accounts = ref<Account[]>([])
const loading = ref(false)
const tb = ref<TrialBalance | null>(null)
const ledger = ref<LedgerReport | null>(null)
const pl = ref<ProfitLoss | null>(null)
const bs = ref<BalanceSheet | null>(null)
const vat = ref<VatReturn | null>(null)

async function load(): Promise<void> {
  loading.value = true
  const period = { from: state.from, to: state.to, branch_id: state.branch_id }
  try {
    if (state.report === 'tb') tb.value = await accountingApi.trialBalance(period)
    if (state.report === 'pl') pl.value = await accountingApi.profitLoss({ ...period, compare: state.compare ? 1 : undefined })
    if (state.report === 'bs') bs.value = await accountingApi.balanceSheet({ date: state.date, branch_id: state.branch_id })
    if (state.report === 'vat') vat.value = await accountingApi.vatReturn(period)
    if (state.report === 'ledger')
      ledger.value = state.account_id ? await accountingApi.ledger({ ...period, account_id: state.account_id, page: state.page }) : null
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}

watch(
  () => ({ ...state }),
  (now, before) => {
    if (before && now.page === before.page && (now.account_id !== before.account_id || now.from !== before.from || now.to !== before.to))
      state.page = 1
    const query: Record<string, string> = { report: state.report }
    if (state.report === 'bs') query.date = state.date
    else Object.assign(query, { from: state.from, to: state.to })
    if (state.branch_id) query.branch_id = state.branch_id
    if (state.report === 'ledger' && state.account_id) query.account_id = state.account_id
    if (state.report === 'ledger' && state.page > 1) query.page = String(state.page)
    if (state.report === 'pl' && state.compare) query.compare = '1'
    void router.replace({ query })
    void load()
  },
  { deep: true },
)
onMounted(async () => {
  void loadBranches()
  void load()
  accounts.value = await accountingApi.accounts().catch(() => [])
})

// ---- Period presets -------------------------------------------------------------------------
const presets = computed(() => {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const qStart = Math.floor(m / 3) * 3
  return [
    { key: 'this_month', from: iso(new Date(y, m, 1)), to: today() },
    { key: 'last_month', from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) },
    { key: 'this_quarter', from: iso(new Date(y, qStart, 1)), to: today() },
    { key: 'last_quarter', from: iso(new Date(y, qStart - 3, 1)), to: iso(new Date(y, qStart, 0)) },
    { key: 'this_year', from: iso(new Date(y, 0, 1)), to: today() },
    { key: 'last_year', from: iso(new Date(y - 1, 0, 1)), to: iso(new Date(y - 1, 11, 31)) },
  ]
})
function preset(p: { from: string; to: string }): void {
  state.from = p.from
  state.to = p.to
}

// ---- Helpers --------------------------------------------------------------------------------
const plRows = (tree: Tree) => tree.rows
const ledgerFor = (accountId: string | undefined) =>
  accountId ? { name: 'accounting.reports', query: { report: 'ledger', account_id: accountId, from: state.from, to: state.to } } : null
const bsLedgerFor = (accountId: string | undefined) =>
  accountId ? { name: 'accounting.reports', query: { report: 'ledger', account_id: accountId, from: '2000-01-01', to: state.date } } : null
const tbBalanced = computed(
  () => !!tb.value && Math.abs(Number(tb.value.totals.closing_debit) - Number(tb.value.totals.closing_credit)) < 0.01,
)

const print = () => window.print()

function downloadCsv(): void {
  let rows: (string | number)[][] = []
  const name = (r: { name_en: string; name_ar: string | null }) => local(r.name_en, r.name_ar)
  if (state.report === 'tb' && tb.value) {
    rows = [
      ['Code', 'Account', 'Opening Dr', 'Opening Cr', 'Debit', 'Credit', 'Closing Dr', 'Closing Cr'],
      ...tb.value.data.map((r) => [
        r.code,
        name(r),
        r.opening_debit,
        r.opening_credit,
        r.debit,
        r.credit,
        r.closing_debit,
        r.closing_credit,
      ]),
    ]
  } else if (state.report === 'ledger' && ledger.value) {
    rows = [
      ['Date', 'Entry', 'Reference', 'Memo', 'Party', 'Debit', 'Credit', 'Balance'],
      ['', '', '', 'Opening balance', '', '', '', ledger.value.opening],
      ...ledger.value.data.map((r) => [r.date, r.code, r.reference ?? '', r.memo ?? '', r.party ?? '', r.debit, r.credit, r.balance]),
    ]
  } else if (state.report === 'pl' && pl.value) {
    rows = [
      ['Code', 'Account', 'Amount'],
      ...[...pl.value.sections.income.rows, ...pl.value.sections.expense.rows].map((r) => [r.code, name(r), r.amount]),
    ]
    rows.push(['', 'Profit', pl.value.profit])
  } else if (state.report === 'bs' && bs.value) {
    rows = [
      ['Code', 'Account', 'Amount'],
      ...(['asset', 'liability', 'equity'] as const).flatMap((s) => bs.value!.sections[s].rows.map((r) => [r.code, name(r), r.amount])),
    ]
  } else if (state.report === 'vat' && vat.value) {
    rows = Object.entries(vat.value).map(([k, v]) => [k, String(v)])
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  link.download = `${state.report}-${state.report === 'bs' ? state.date : `${state.from}_${state.to}`}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template #actions>
        <AppButton :icon="Download" @click="downloadCsv">{{ t('accounting.reports.csv') }}</AppButton>
        <AppButton :icon="Printer" @click="print">{{ t('accounting.reports.print') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div class="mb-4 flex flex-wrap gap-2 print:hidden">
      <button
        v-for="r in reports"
        :key="r"
        type="button"
        class="rounded-lg px-3 py-2 text-sm font-medium"
        :class="state.report === r ? 'bg-primary text-white' : 'bg-surface text-ink-soft shadow-(--shadow-card) hover:text-ink'"
        @click="state.report = r"
      >
        {{ t(`accounting.reports.${r}`) }}
      </button>
    </div>

    <AppCard class="mb-4 print:hidden">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <template v-if="state.report === 'bs'">
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('accounting.reports.as_of') }}</span>
            <input v-model.lazy="state.date" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
          </label>
        </template>
        <template v-else>
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
            <input v-model.lazy="state.from" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
          </label>
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
            <input v-model.lazy="state.to" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
          </label>
        </template>
        <label v-if="state.report !== 'vat' && branches.length > 1" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.branch') }}</span>
          <select v-model="state.branch_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('reports.all_branches') }}</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
          </select>
        </label>
        <label v-if="state.report === 'ledger'" class="grid gap-1" style="min-width: 18rem">
          <span class="text-xs text-ink-soft">{{ t('accounting.account') }}</span>
          <AccountSelect v-model="state.account_id" :accounts="accounts" />
        </label>
        <AppCheckbox v-if="state.report === 'pl'" v-model="state.compare" :label="t('accounting.reports.compare')" class="mb-2.5" />
      </div>
      <div v-if="state.report !== 'bs'" class="mt-3 flex flex-wrap gap-1.5">
        <button
          v-for="p in presets"
          :key="p.key"
          type="button"
          class="rounded-full border px-3 py-1 text-xs"
          :class="
            state.from === p.from && state.to === p.to
              ? 'border-primary bg-primary text-white'
              : 'border-line text-ink-soft hover:bg-surface-muted'
          "
          @click="preset(p)"
        >
          {{ t(`accounting.presets.${p.key}`) }}
        </button>
      </div>
    </AppCard>

    <div class="mb-3 hidden print:block">
      <h2 class="text-lg font-bold">{{ t(`accounting.reports.${state.report}`) }}</h2>
      <p class="text-sm">{{ state.report === 'bs' ? format.date(state.date) : `${format.date(state.from)} – ${format.date(state.to)}` }}</p>
    </div>

    <div v-if="loading" class="py-16 text-center"><AppSpinner /></div>

    <!-- Profit and loss -->
    <template v-else-if="state.report === 'pl' && pl">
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
              <tr v-for="r in plRows(pl.sections[section])" :key="r.code + r.name_en" :class="r.is_group ? 'font-semibold' : ''">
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

    <!-- Balance sheet -->
    <template v-else-if="state.report === 'bs' && bs">
      <div class="mb-4 rounded-lg p-3 text-sm" :class="bs.balanced ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'">
        {{ bs.balanced ? t('accounting.reports.bs_balanced') : t('accounting.reports.bs_unbalanced') }}
      </div>
      <div class="grid gap-4 lg:grid-cols-2">
        <AppCard :title="t('accounting.types.asset')" :padded="false">
          <table class="w-full text-sm">
            <tbody class="divide-y divide-line">
              <tr v-for="r in bs.sections.asset.rows" :key="r.code" :class="r.is_group ? 'font-semibold' : ''">
                <td class="py-2 ps-4" :style="{ paddingInlineStart: `${1 + r.depth * 1.25}rem` }">
                  <RouterLink v-if="!r.is_group && bsLedgerFor(r.account_id)" :to="bsLedgerFor(r.account_id)!" class="hover:underline">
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
                    <RouterLink v-if="!r.is_group && bsLedgerFor(r.account_id)" :to="bsLedgerFor(r.account_id)!" class="hover:underline">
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

    <!-- Trial balance -->
    <template v-else-if="state.report === 'tb' && tb">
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

    <!-- Account ledger -->
    <template v-else-if="state.report === 'ledger'">
      <AppCard v-if="!ledger" class="text-center text-sm text-ink-soft">{{ t('accounting.reports.pick_ledger') }}</AppCard>
      <template v-else>
        <div class="mb-4 grid gap-4 sm:grid-cols-4">
          <AppCard v-for="k in ['opening', 'debit', 'credit', 'closing'] as const" :key="k">
            <p class="text-xs text-ink-soft">{{ t(`accounting.reports.ledger_${k}`) }}</p>
            <p class="mt-1 text-lg font-semibold tabular-nums">{{ amount(ledger[k]) }}</p>
          </AppCard>
        </div>
        <AppCard :padded="false">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 text-sm">
            <span class="font-medium">{{ ledger.account.code }} · {{ local(ledger.account.name_en, ledger.account.name_ar) }}</span>
            <span class="text-ink-soft">
              {{ t('accounting.reports.lines', { count: format.number(ledger.count) }) }}
              <template v-if="ledger.last_page > 1">
                ·
                <button type="button" class="px-1 disabled:opacity-40" :disabled="state.page <= 1" @click="state.page--">‹</button>
                {{ ledger.page }} / {{ ledger.last_page }}
                <button type="button" class="px-1 disabled:opacity-40" :disabled="state.page >= ledger.last_page" @click="state.page++">
                  ›
                </button>
              </template>
            </span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="border-b border-line text-xs text-ink-soft">
                <tr>
                  <th class="px-4 py-3 text-start font-medium">{{ t('accounting.date') }}</th>
                  <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.code') }}</th>
                  <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.reference') }}</th>
                  <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.memo') }}</th>
                  <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.party') }}</th>
                  <th class="px-4 py-3 text-end font-medium">{{ t('accounting.debit') }}</th>
                  <th class="px-4 py-3 text-end font-medium">{{ t('accounting.credit') }}</th>
                  <th class="px-4 py-3 text-end font-medium">{{ t('accounting.reports.balance') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                <tr class="bg-surface-muted/50 text-ink-soft">
                  <td colspan="7" class="px-4 py-2">{{ t('accounting.reports.ledger_opening') }}</td>
                  <td class="px-4 py-2 text-end tabular-nums">{{ amount(ledger.opening) }}</td>
                </tr>
                <tr v-for="r in ledger.data" :key="r.id" class="hover:bg-surface-muted/60">
                  <td class="px-4 py-2 whitespace-nowrap">{{ format.date(r.date) }}</td>
                  <td class="px-4 py-2 font-mono text-xs whitespace-nowrap">
                    <RouterLink :to="{ name: 'accounting.journal', params: { id: r.entry_id } }" class="hover:underline">{{
                      r.code
                    }}</RouterLink>
                  </td>
                  <td class="px-4 py-2 font-mono text-xs">
                    <RouterLink
                      v-if="sourceRoute(r.source_type, r.source_id)"
                      :to="sourceRoute(r.source_type, r.source_id)!"
                      class="hover:underline"
                    >
                      {{ r.reference || '—' }}
                    </RouterLink>
                    <span v-else>{{ r.reference || '—' }}</span>
                  </td>
                  <td class="max-w-xs truncate px-4 py-2">{{ r.memo || '' }}</td>
                  <td class="px-4 py-2">{{ r.party || '' }}</td>
                  <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.debit, true) }}</td>
                  <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.credit, true) }}</td>
                  <td class="px-4 py-2 text-end font-medium tabular-nums">{{ amount(r.balance) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </AppCard>
      </template>
    </template>

    <!-- VAT return -->
    <template v-else-if="state.report === 'vat' && vat">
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
  </div>
</template>
