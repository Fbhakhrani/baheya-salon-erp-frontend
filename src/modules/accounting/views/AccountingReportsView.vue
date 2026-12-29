<script setup lang="ts">
import { Download, Printer } from 'lucide-vue-next'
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
import AccountLedgerReport from '../components/reports/AccountLedgerReport.vue'
import AgingReport from '../components/reports/AgingReport.vue'
import BalanceSheetReport from '../components/reports/BalanceSheetReport.vue'
import CashFlowReport from '../components/reports/CashFlowReport.vue'
import EquityChangesReport from '../components/reports/EquityChangesReport.vue'
import GrniReport from '../components/reports/GrniReport.vue'
import InventoryReconReport from '../components/reports/InventoryReconReport.vue'
import ProfitLossReport from '../components/reports/ProfitLossReport.vue'
import TrialBalanceReport from '../components/reports/TrialBalanceReport.vue'
import VatReturnReport from '../components/reports/VatReturnReport.vue'
import {
  accountingApi,
  type Account,
  type Aging,
  type GrniAging,
  type InventoryReconciliation,
  type BalanceSheet,
  type CashFlow,
  type EquityChanges,
  type LedgerReport,
  type ProfitLoss,
  type TrialBalance,
  type VatReturn,
  type CostCenter,
} from '../api'
import { iso, monthStart, today, useBooks } from '../shared'

/** The financial statements, all read from the journal. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const { local } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()

type Report = 'tb' | 'ledger' | 'pl' | 'bs' | 'cf' | 'eq' | 'ar' | 'ap' | 'grni' | 'inv' | 'vat'
const reports: Report[] = ['pl', 'bs', 'cf', 'eq', 'tb', 'ledger', 'ar', 'ap', 'grni', 'inv', 'vat']
/** Reports read on one day rather than over a period. */
const onADay: Report[] = ['bs', 'ar', 'ap', 'grni']
const q = route.query
const state = reactive({
  report: (reports.includes(q.report as Report) ? q.report : 'pl') as Report,
  from: String(q.from ?? monthStart()),
  to: String(q.to ?? today()),
  date: String(q.date ?? today()),
  branch_id: String(q.branch_id ?? ''),
  cost_center_id: String(q.cost_center_id ?? ''),
  account_id: (q.account_id as string | undefined) ?? null,
  compare: q.compare === '1',
  page: Number(q.page ?? 1),
})

const accounts = ref<Account[]>([])
const costCenters = ref<CostCenter[]>([])
const loading = ref(false)
const tb = ref<TrialBalance | null>(null)
const ledger = ref<LedgerReport | null>(null)
const pl = ref<ProfitLoss | null>(null)
const bs = ref<BalanceSheet | null>(null)
const vat = ref<VatReturn | null>(null)
const cf = ref<CashFlow | null>(null)
const eq = ref<EquityChanges | null>(null)
const aging = ref<Aging | null>(null)
const grni = ref<GrniAging | null>(null)
const inv = ref<InventoryReconciliation | null>(null)

/** Each load is numbered; only the latest one may show its result, so a slow earlier answer never overwrites a newer one. */
let latest = 0

async function load(): Promise<void> {
  const mine = ++latest
  const current = () => mine === latest
  loading.value = true
  const report = state.report
  const period = { from: state.from, to: state.to, branch_id: state.branch_id, cost_center_id: state.cost_center_id }
  try {
    if (report === 'tb') {
      const result = await accountingApi.trialBalance(period)
      if (current()) tb.value = result
    } else if (report === 'pl') {
      const result = await accountingApi.profitLoss({ ...period, compare: state.compare ? 1 : undefined })
      if (current()) pl.value = result
    } else if (report === 'bs') {
      const result = await accountingApi.balanceSheet({ date: state.date, branch_id: state.branch_id })
      if (current()) bs.value = result
    } else if (report === 'vat') {
      const result = await accountingApi.vatReturn(period)
      if (current()) vat.value = result
    } else if (report === 'cf') {
      const result = await accountingApi.cashFlow(period)
      if (current()) cf.value = result
    } else if (report === 'eq') {
      const result = await accountingApi.equityChanges(period)
      if (current()) eq.value = result
    } else if (report === 'ar' || report === 'ap') {
      const result = await accountingApi.aging({
        kind: report === 'ar' ? 'receivable' : 'payable',
        date: state.date,
        branch_id: state.branch_id,
      })
      if (current()) aging.value = result
    } else if (report === 'grni') {
      const result = await accountingApi.grniAging({ date: state.date, branch_id: state.branch_id })
      if (current()) grni.value = result
    } else if (report === 'inv') {
      const result = await accountingApi.inventoryReconciliation({ branch_id: state.branch_id })
      if (current()) inv.value = result
    } else if (report === 'ledger') {
      const result = state.account_id ? await accountingApi.ledger({ ...period, account_id: state.account_id, page: state.page }) : null
      if (current()) ledger.value = result
    }
  } catch (error) {
    if (current()) toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    if (current()) loading.value = false
  }
}

watch(
  () => ({ ...state }),
  (now, before) => {
    if (before && now.page === before.page && (now.account_id !== before.account_id || now.from !== before.from || now.to !== before.to))
      state.page = 1
    const query: Record<string, string> = { report: state.report }
    if (onADay.includes(state.report)) query.date = state.date
    else if (state.report !== 'inv') Object.assign(query, { from: state.from, to: state.to })
    if (state.branch_id) query.branch_id = state.branch_id
    if (state.cost_center_id && ['pl', 'tb', 'ledger'].includes(state.report)) query.cost_center_id = state.cost_center_id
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
  void accountingApi
    .costCenters()
    .then((list) => (costCenters.value = list))
    .catch(() => undefined)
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
      ...ledger.value.data.map((r) => [
        r.date,
        r.code,
        r.reference ?? '',
        r.memo ?? '',
        r.party ? local(r.party.en, r.party.ar) : '',
        r.debit,
        r.credit,
        r.balance,
      ]),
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
  } else if (state.report === 'cf' && cf.value) {
    const c = cf.value
    rows = [
      ['Section', 'Code', 'Account', 'Amount'],
      ['Operating', '', 'Profit for the period', c.profit],
      ['Operating', '', 'Depreciation', c.depreciation],
    ]
    for (const section of ['operating', 'investing', 'financing'] as const) {
      rows.push(...c[section].lines.map((l) => [section, l.code, name(l), l.amount]))
      rows.push([section, '', 'Total', c[section].total])
    }
    rows.push(
      ['', '', 'Net change in cash', c.net_change],
      ['', '', 'Cash at the start', c.opening_cash],
      ['', '', 'Cash at the end', c.closing_cash],
    )
  } else if (state.report === 'eq' && eq.value) {
    rows = [
      ['Code', 'Account', 'Opening', 'Profit', 'Put in', 'Taken out', 'Closing'],
      ...eq.value.columns.map((c) => [
        c.code,
        c.account_id ? name(c) : 'Profit not yet retained',
        c.opening,
        c.profit,
        c.added,
        c.withdrawn,
        c.closing,
      ]),
    ]
  } else if ((state.report === 'ar' || state.report === 'ap') && aging.value) {
    rows = [
      ['Code', 'Name', 'Not yet due', '1-30', '31-60', '61-90', 'Over 90', 'Total'],
      ...aging.value.rows.map((r) => [r.code ?? '', local(r.name_en, r.name_ar), r.current, r.d30, r.d60, r.d90, r.over90, r.total]),
    ]
  } else if (state.report === 'grni' && grni.value) {
    rows = [
      ['Document', 'Supplier', 'Date', 'Days', 'Billed', 'Open'],
      ...grni.value.rows.map((r) => [r.code ?? '', local(r.supplier_en, r.supplier_ar), r.date, r.days, r.billed.join(' '), r.amount]),
    ]
  } else if (state.report === 'inv' && inv.value) {
    rows = [
      ['Entry', 'Reference', 'Date', 'Reason', 'Stock', 'Books', 'Difference'],
      ...inv.value.documents.map((d) => [d.entry_code ?? '', d.reference ?? '', d.date ?? '', d.reason, d.stock, d.books, d.difference]),
    ]
  } else if (state.report === 'vat' && vat.value) {
    rows = Object.entries(vat.value).map(([k, v]) => [k, String(v)])
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  link.download = `${state.report}-${onADay.includes(state.report) || state.report === 'inv' ? state.date : `${state.from}_${state.to}`}.csv`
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
        <template v-if="onADay.includes(state.report)">
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('accounting.reports.as_of') }}</span>
            <input v-model.lazy="state.date" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
          </label>
        </template>
        <template v-else-if="state.report !== 'inv'">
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
        <label v-if="['pl', 'tb', 'ledger'].includes(state.report) && costCenters.length" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.cost_center') }}</span>
          <select v-model="state.cost_center_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('cost_centers.all') }}</option>
            <option v-for="c in costCenters" :key="c.id" :value="c.id">{{ local(c.name_en, c.name_ar) }}</option>
          </select>
        </label>
        <label v-if="state.report === 'ledger'" class="grid gap-1" style="min-width: 18rem">
          <span class="text-xs text-ink-soft">{{ t('accounting.account') }}</span>
          <AccountSelect v-model="state.account_id" :accounts="accounts" />
        </label>
        <AppCheckbox v-if="state.report === 'pl'" v-model="state.compare" :label="t('accounting.reports.compare')" class="mb-2.5" />
      </div>
      <div v-if="!onADay.includes(state.report) && state.report !== 'inv'" class="mt-3 flex flex-wrap gap-1.5">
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
          <AppSpinner v-if="loading && state.from === p.from && state.to === p.to" class="me-1 inline size-3 align-[-2px]" />
          {{ t(`accounting.presets.${p.key}`) }}
        </button>
      </div>
    </AppCard>

    <div class="mb-3 hidden print:block">
      <h2 class="text-lg font-bold">{{ t(`accounting.reports.${state.report}`) }}</h2>
      <p class="text-sm">
        {{ onADay.includes(state.report) ? format.date(state.date) : `${format.date(state.from)} – ${format.date(state.to)}` }}
      </p>
    </div>

    <div
      v-if="loading"
      class="flex flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface py-16 text-sm text-ink-soft"
      role="status"
      aria-live="polite"
      data-test="report-loading"
    >
      <AppSpinner class="size-8 text-primary" />
      <span>{{ t('accounting.reports.loading', { report: t(`accounting.reports.${state.report}`) }) }}</span>
    </div>

    <!-- Profit and loss -->
    <ProfitLossReport v-else-if="state.report === 'pl' && pl" :pl="pl" :from="state.from" :to="state.to" />

    <!-- Balance sheet -->
    <BalanceSheetReport v-else-if="state.report === 'bs' && bs" :bs="bs" :date="state.date" />

    <!-- Trial balance -->
    <TrialBalanceReport v-else-if="state.report === 'tb' && tb" :tb="tb" :from="state.from" :to="state.to" />

    <!-- Account ledger -->
    <AccountLedgerReport v-else-if="state.report === 'ledger'" v-model:page="state.page" :ledger="ledger" />

    <!-- Cash flow -->
    <CashFlowReport v-else-if="state.report === 'cf' && cf" :cf="cf" :from="state.from" :to="state.to" />

    <!-- Changes in equity -->
    <EquityChangesReport v-else-if="state.report === 'eq' && eq" :eq="eq" />

    <!-- Aged receivables and payables -->
    <AgingReport v-else-if="(state.report === 'ar' || state.report === 'ap') && aging" :aging="aging" />

    <!-- Received, not yet billed -->
    <GrniReport v-else-if="state.report === 'grni' && grni" :grni="grni" />

    <!-- Stock against the books -->
    <InventoryReconReport v-else-if="state.report === 'inv' && inv" :recon="inv" />

    <!-- VAT return -->
    <VatReturnReport v-else-if="state.report === 'vat' && vat" :vat="vat" />
  </div>
</template>
