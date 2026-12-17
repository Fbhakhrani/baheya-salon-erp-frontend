<script setup lang="ts">
import { ChevronDown, Download, Info, SlidersHorizontal, X } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import RecordPicker from '@/components/search/RecordPicker.vue'
import type { Localized } from '@/components/search/types'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { reportsApi, type LookupField, type Report, type ReportFilters, type ReportName, type SalesGroup } from './api'

/**
 * Sales reports: by period, payment method, staff member (with every commission line), item,
 * client and invoice, and the VAT figures. Every report can be narrowed by the same filters.
 */
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const router = useRouter()
const session = useSession()
const { branches, load: loadBranches } = useBookingBranch()

const tabs = computed<ReportName[]>(() =>
  (['sales', 'payments', 'staff', 'commission', 'items', 'clients', 'invoices', 'vat'] as ReportName[]).filter(
    (name) => name !== 'commission' || session.can('staff.commissions'),
  ),
)
const tab = ref<ReportName>('sales')

// ---- Period -------------------------------------------------------------------------------
type Preset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'last_quarter'
  | 'this_year'
  | 'last_year'
  | 'custom'
const presets: Preset[] = [
  'today',
  'yesterday',
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'this_quarter',
  'last_quarter',
  'this_year',
  'last_year',
  'custom',
]
const iso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The dates of a preset. Weeks start on Sunday, as the working week does in Saudi Arabia. */
function presetRange(preset: Preset): [string, string] | null {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const day = (offset: number) => new Date(y, m, d + offset)
  const quarter = Math.floor(m / 3) * 3
  switch (preset) {
    case 'today':
      return [iso(now), iso(now)]
    case 'yesterday':
      return [iso(day(-1)), iso(day(-1))]
    case 'this_week':
      return [iso(day(-now.getDay())), iso(now)]
    case 'last_week':
      return [iso(day(-now.getDay() - 7)), iso(day(-now.getDay() - 1))]
    case 'this_month':
      return [iso(new Date(y, m, 1)), iso(now)]
    case 'last_month':
      return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]
    case 'this_quarter':
      return [iso(new Date(y, quarter, 1)), iso(now)]
    case 'last_quarter':
      return [iso(new Date(y, quarter - 3, 1)), iso(new Date(y, quarter, 0))]
    case 'this_year':
      return [iso(new Date(y, 0, 1)), iso(now)]
    case 'last_year':
      return [iso(new Date(y - 1, 0, 1)), iso(new Date(y - 1, 11, 31))]
    default:
      return null
  }
}

const preset = ref<Preset>('this_month')
const [startFrom, startTo] = presetRange('this_month') as [string, string]

// ---- Filters ------------------------------------------------------------------------------
type Picked = { ids: string[]; labels: Localized[] }
const picked = reactive<Record<LookupField, Picked>>({
  staff: { ids: [], labels: [] },
  client: { ids: [], labels: [] },
  cashier: { ids: [], labels: [] },
  category: { ids: [], labels: [] },
})
const kinds = reactive<Picked>({ ids: [], labels: [] })
const methods = reactive<Picked>({ ids: [], labels: [] })
const filters = reactive<{ from: string; to: string; branch_id: string; group: SalesGroup; type: '' | 'invoice' | 'credit_note' }>({
  from: startFrom,
  to: startTo,
  branch_id: '',
  group: 'day',
  type: '',
})

watch(preset, (value) => {
  const range = presetRange(value)
  if (range) [filters.from, filters.to] = range
})
/** Typing dates by hand makes it a custom period. */
function setDate(key: 'from' | 'to', value: string): void {
  filters[key] = value
  preset.value = 'custom'
}

type FilterKey = 'staff' | 'client' | 'cashier' | 'category' | 'kind' | 'method' | 'type'
/** Which filters make sense on each report. */
const available: Record<ReportName, FilterKey[]> = {
  sales: ['type', 'staff', 'category', 'kind', 'method', 'cashier', 'client'],
  payments: ['type', 'method', 'cashier', 'client'],
  staff: ['type', 'staff', 'category', 'kind'],
  commission: ['type', 'staff', 'category'],
  items: ['type', 'kind', 'category', 'staff', 'client'],
  clients: ['client', 'staff', 'category', 'kind', 'method'],
  invoices: ['type', 'client', 'cashier', 'method', 'staff', 'category', 'kind'],
  vat: ['type', 'kind', 'category'],
}
const shows = (key: FilterKey) => available[tab.value].includes(key)

const kindOptions = ['service', 'product', 'gift_card', 'package', 'wallet_topup']
const methodOptions = ['cash', 'card', 'bank_transfer', 'stc_pay', 'tabby', 'tamara', 'amazon', 'wallet', 'gift_card']
/** The choices of a fixed list, found by part of their name. */
const listLookup = (values: string[], label: (v: string) => string) => (term: string) =>
  Promise.resolve(
    values
      .map((v) => ({ id: v, label: { en: label(v), ar: label(v) } }))
      .filter((o) => o.label.en.toLowerCase().includes(term.trim().toLowerCase())),
  )
const kindLookup = listLookup(kindOptions, (v) => t(`reports.kinds.${v}`))
const methodLookup = listLookup(methodOptions, (v) => t(`pos.methods.${v}`))
const lookup = (field: LookupField) => (term: string) => reportsApi.lookup(field, term)

const showFilters = ref(false)
/** How many filters of this report are in use (the period and branch are not counted). */
const activeCount = computed(
  () =>
    (shows('staff') ? picked.staff.ids.length : 0) +
    (shows('client') ? picked.client.ids.length : 0) +
    (shows('cashier') ? picked.cashier.ids.length : 0) +
    (shows('category') ? picked.category.ids.length : 0) +
    (shows('kind') ? kinds.ids.length : 0) +
    (shows('method') ? methods.ids.length : 0) +
    (shows('type') && filters.type ? 1 : 0),
)
function clearFilters(): void {
  for (const p of [...Object.values(picked), kinds, methods]) {
    p.ids = []
    p.labels = []
  }
  filters.type = ''
}

/** What goes to the server: only the filters this report understands. */
const query = computed<ReportFilters>(() => ({
  from: filters.from,
  to: filters.to,
  branch_id: filters.branch_id,
  group: filters.group,
  type: shows('type') ? filters.type : '',
  staff_member_id: shows('staff') ? picked.staff.ids : [],
  client_id: shows('client') ? picked.client.ids : [],
  issued_by: shows('cashier') ? picked.cashier.ids : [],
  category_id: shows('category') ? picked.category.ids : [],
  kind: shows('kind') ? kinds.ids : [],
  method: shows('method') ? methods.ids : [],
}))

// ---- Loading ------------------------------------------------------------------------------
const report = ref<Report | null>(null)
const loading = ref(false)
const downloading = ref(false)
let ticket = 0

async function load(): Promise<void> {
  if (!filters.from || !filters.to) return
  const mine = ++ticket
  loading.value = true
  try {
    const next = await reportsApi.get(tab.value, query.value)
    if (mine === ticket) report.value = next
  } catch {
    if (mine === ticket) toast.error(t('common.something_wrong'))
  } finally {
    if (mine === ticket) loading.value = false
  }
}
onMounted(() => {
  void loadBranches()
  void load()
})
watch([tab, () => JSON.stringify(query.value)], () => {
  report.value = null
  void load()
})

async function download(): Promise<void> {
  downloading.value = true
  try {
    await reportsApi.csv(tab.value, query.value)
  } finally {
    downloading.value = false
  }
}

// ---- Columns ------------------------------------------------------------------------------
type Col = { key: string; kind?: 'money' | 'count' | 'text' | 'percent' }
const salesLabel = computed<Col>(() =>
  ['branch', 'cashier'].includes(filters.group) ? { key: filters.group, kind: 'text' } : { key: 'period', kind: 'text' },
)
const columns = computed<Record<ReportName, Col[]>>(() => ({
  sales: [
    salesLabel.value,
    { key: 'invoices', kind: 'count' },
    { key: 'credit_notes', kind: 'count' },
    { key: 'sales' },
    { key: 'refunds' },
    { key: 'discounts' },
    { key: 'net' },
    { key: 'vat' },
    { key: 'total' },
    { key: 'cost' },
    { key: 'margin' },
  ],
  payments: [{ key: 'method', kind: 'text' }, { key: 'payments', kind: 'count' }, { key: 'taken' }, { key: 'paid_back' }, { key: 'net' }],
  staff: [
    { key: 'name', kind: 'text' },
    { key: 'services', kind: 'count' },
    { key: 'service_sales' },
    { key: 'product_sales' },
    { key: 'net' },
    { key: 'commission' },
  ],
  commission: [
    { key: 'issued_at', kind: 'text' },
    { key: 'code', kind: 'text' },
    { key: 'staff', kind: 'text' },
    { key: 'service', kind: 'text' },
    { key: 'quantity', kind: 'count' },
    { key: 'net' },
    { key: 'rate', kind: 'text' },
    { key: 'rate_source', kind: 'text' },
    { key: 'commission' },
  ],
  items: [
    { key: 'name', kind: 'text' },
    { key: 'kind', kind: 'text' },
    { key: 'quantity', kind: 'count' },
    { key: 'discount' },
    { key: 'net' },
    { key: 'cost' },
    { key: 'margin' },
    { key: 'margin_percent', kind: 'percent' },
  ],
  clients: [
    { key: 'client', kind: 'text' },
    { key: 'mobile', kind: 'text' },
    { key: 'visits', kind: 'count' },
    { key: 'sales' },
    { key: 'refunds' },
    { key: 'net' },
    { key: 'total' },
    { key: 'last_visit', kind: 'text' },
  ],
  invoices: [
    { key: 'issued_at', kind: 'text' },
    { key: 'code', kind: 'text' },
    { key: 'type', kind: 'text' },
    { key: 'branch', kind: 'text' },
    { key: 'client', kind: 'text' },
    { key: 'cashier', kind: 'text' },
    { key: 'methods', kind: 'text' },
    { key: 'discount' },
    { key: 'net' },
    { key: 'vat' },
    { key: 'total' },
  ],
  vat: [
    { key: 'vat_rate', kind: 'text' },
    { key: 'sales_net' },
    { key: 'sales_vat' },
    { key: 'refunds_net' },
    { key: 'refunds_vat' },
    { key: 'net' },
    { key: 'vat' },
  ],
}))
const cols = computed(() => columns.value[tab.value])

/** Amounts without the currency, so wide reports fit; the page says they are in SAR. */
const amount = (v: number): string =>
  new Intl.NumberFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    v,
  )
const local = (en: unknown, ar: unknown): string => {
  const value = (locale.value === 'ar' && ar) || en
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}
const month = (day: string) =>
  new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' }).format(
    new Date(`${day}T12:00:00`),
  )

function cell(row: Record<string, string | number | null>, col: Col): string {
  switch (col.key) {
    case 'name':
      return local(row.name_en, row.name_ar)
    case 'period': {
      const day = String(row.day)
      if (filters.group === 'month') return month(day)
      if (filters.group === 'week') return t('reports.week_of', { date: format.date(day) })
      return format.date(day)
    }
    case 'branch':
      return local(row.name_en ?? row.branch_en, row.name_ar ?? row.branch_ar)
    case 'cashier':
      return String((tab.value === 'sales' ? row.name_en : row.cashier) || t('reports.unknown_cashier'))
    case 'method':
      return t(`pos.methods.${row.method}`)
    case 'methods':
      return String(row.methods || '')
        .split(',')
        .filter(Boolean)
        .map((m) => t(`pos.methods.${m}`))
        .join(', ')
    case 'kind':
      return t(`reports.kinds.${row.kind}`)
    case 'type':
      return t(`reports.types.${row.type}`)
    case 'day':
    case 'last_visit':
      return row[col.key] ? format.date(String(row[col.key])) : '—'
    case 'issued_at':
    case 'code':
      return String(row[col.key] ?? '')
    case 'staff':
      return local(row.staff_en, row.staff_ar)
    case 'service':
      return local(row.name_en, row.name_ar)
    case 'client':
      return tab.value === 'clients' ? local(row.name_en, row.name_ar) : String(row.client || '—')
    case 'mobile':
      return format.phone(row.mobile ? String(row.mobile) : null)
    case 'rate':
      if (!row.rate_type) return '—'
      return row.rate_type === 'percent' ? `${Number(row.rate_value)}%` : amount(Number(row.rate_value))
    case 'rate_source':
      return t(`reports.sources.${row.rate_source ?? 'none'}`)
    case 'vat_rate':
      return `${Number(row.vat_rate)}%`
  }
  const v = row[col.key]
  if (v === null || v === undefined) return '—'
  if (col.kind === 'percent') return `${v}%`
  if (col.kind === 'count') return format.number(v)
  return amount(Number(v))
}
function total(col: Col, i: number): string {
  if (i === 0) return t('reports.total')
  if (tab.value === 'invoices' && col.key === 'code') return format.number(report.value?.totals.invoices)
  const v = report.value?.totals[col.key]
  if (v === undefined || col.kind === 'text') return ''
  return col.kind === 'count' ? format.number(v) : amount(Number(v))
}

// ---- Drilling down ------------------------------------------------------------------------
const clickable = computed(() => ['sales', 'staff', 'clients', 'invoices', 'commission'].includes(tab.value))
function open(row: Record<string, string | number | null>): void {
  if (tab.value === 'staff' && session.can('staff.commissions') && row.staff_member_id) {
    // The services behind this staff member's commission.
    picked.staff = { ids: [String(row.staff_member_id)], labels: [{ en: String(row.name_en), ar: String(row.name_ar || row.name_en) }] }
    tab.value = 'commission'
  } else if (tab.value === 'clients' && row.client_id) {
    void router.push({ name: 'clients.show', params: { id: String(row.client_id) } })
  } else if (tab.value === 'invoices' && row.invoice_id) {
    void router.push({ name: 'invoice', params: { id: String(row.invoice_id) } })
  } else if (tab.value === 'sales' && row.day && ['day', 'week', 'month'].includes(filters.group)) {
    // The invoices of that day, week or month.
    const start = new Date(`${row.day}T12:00:00`)
    const end =
      filters.group === 'day'
        ? start
        : filters.group === 'week'
          ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
          : new Date(start.getFullYear(), start.getMonth() + 1, 0)
    filters.from = String(row.day)
    filters.to = iso(end) > filters.to ? filters.to : iso(end)
    preset.value = 'custom'
    tab.value = 'invoices'
  }
}

const helpOpen = ref(true)
const helpPoints = ['services', 'order', 'salary', 'base', 'covered', 'refunds', 'imported', 'detail'] as const
</script>

<template>
  <div>
    <PageHeader :title="t('reports.title')">
      <template #actions>
        <AppButton :to="{ name: 'reports.daily' }">{{ t('daily.title') }}</AppButton>
        <AppButton :icon="Download" :loading="downloading" :disabled="!report?.data.length" @click="download">{{
          t('reports.csv')
        }}</AppButton>
      </template>
    </PageHeader>

    <nav v-tab-bar class="tab-bar mb-4 gap-1 rounded-lg bg-surface-muted p-1" role="tablist">
      <button
        v-for="name in tabs"
        :key="name"
        type="button"
        role="tab"
        :aria-selected="tab === name"
        :data-active="tab === name"
        class="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap"
        :class="tab === name ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink'"
        @click="tab = name"
      >
        {{ t(`reports.tabs.${name}`) }}
      </button>
    </nav>

    <!-- Period, branch and the other filters -->
    <AppCard class="mb-4">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.period.label') }}</span>
          <select v-model="preset" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option v-for="p in presets" :key="p" :value="p">{{ t(`reports.period.${p}`) }}</option>
          </select>
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
          <input
            :value="filters.from"
            type="date"
            class="h-10 rounded-lg border border-line bg-surface px-3"
            :max="filters.to"
            @change="setDate('from', ($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
          <input
            :value="filters.to"
            type="date"
            class="h-10 rounded-lg border border-line bg-surface px-3"
            :min="filters.from"
            @change="setDate('to', ($event.target as HTMLInputElement).value)"
          />
        </label>
        <label v-if="branches.length > 1" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('bookings.branch') }}</span>
          <select v-model="filters.branch_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('reports.all_branches') }}</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
          </select>
        </label>
        <label v-if="tab === 'sales'" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.group.label') }}</span>
          <select v-model="filters.group" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option v-for="g in ['day', 'week', 'month', 'branch', 'cashier']" :key="g" :value="g">{{ t(`reports.group.${g}`) }}</option>
          </select>
        </label>
        <div class="ms-auto flex items-center gap-2">
          <button
            v-if="activeCount"
            type="button"
            class="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-ink-soft hover:bg-surface-muted hover:text-ink"
            @click="clearFilters"
          >
            <X class="size-4" />{{ t('reports.filters.clear') }}
          </button>
          <button
            type="button"
            class="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3 hover:bg-surface-muted"
            :aria-expanded="showFilters"
            @click="showFilters = !showFilters"
          >
            <SlidersHorizontal class="size-4" />
            {{ t('reports.filters.button') }}
            <span v-if="activeCount" class="rounded-full bg-primary px-1.5 text-xs font-semibold text-white">{{ activeCount }}</span>
            <ChevronDown class="size-4 transition" :class="showFilters ? 'rotate-180' : ''" />
          </button>
        </div>
      </div>

      <div v-if="showFilters" class="mt-4 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <label v-if="shows('type')" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.filters.type') }}</span>
          <select v-model="filters.type" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('reports.filters.any') }}</option>
            <option value="invoice">{{ t('reports.filters.type_invoice') }}</option>
            <option value="credit_note">{{ t('reports.filters.type_credit_note') }}</option>
          </select>
        </label>
        <div v-if="shows('staff')" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.filters.staff') }}</span>
          <RecordPicker v-model:ids="picked.staff.ids" v-model:labels="picked.staff.labels" :lookup="lookup('staff')" />
        </div>
        <div v-if="shows('client')" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.filters.client') }}</span>
          <RecordPicker v-model:ids="picked.client.ids" v-model:labels="picked.client.labels" :lookup="lookup('client')" />
        </div>
        <div v-if="shows('cashier')" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.filters.cashier') }}</span>
          <RecordPicker v-model:ids="picked.cashier.ids" v-model:labels="picked.cashier.labels" :lookup="lookup('cashier')" />
        </div>
        <div v-if="shows('category')" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.filters.category') }}</span>
          <RecordPicker v-model:ids="picked.category.ids" v-model:labels="picked.category.labels" :lookup="lookup('category')" />
        </div>
        <div v-if="shows('kind')" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.filters.kind') }}</span>
          <RecordPicker v-model:ids="kinds.ids" v-model:labels="kinds.labels" :lookup="kindLookup" />
        </div>
        <div v-if="shows('method')" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.filters.method') }}</span>
          <RecordPicker v-model:ids="methods.ids" v-model:labels="methods.labels" :lookup="methodLookup" />
        </div>
      </div>
    </AppCard>

    <!-- How commission is worked out -->
    <div v-if="tab === 'staff' || tab === 'commission'" class="mb-4 rounded-(--radius-card) border border-info/20 bg-info-soft text-sm">
      <button
        type="button"
        class="flex w-full items-center gap-2 px-4 py-3 text-start font-medium text-info"
        :aria-expanded="helpOpen"
        @click="helpOpen = !helpOpen"
      >
        <Info class="size-4 shrink-0" />
        {{ t('reports.commission_help.title') }}
        <ChevronDown class="ms-auto size-4 transition" :class="helpOpen ? 'rotate-180' : ''" />
      </button>
      <ul v-if="helpOpen" class="list-disc space-y-1.5 px-4 pb-4 ps-10 text-ink-soft">
        <li v-for="point in helpPoints" :key="point">{{ t(`reports.commission_help.${point}`) }}</li>
        <li v-if="tab === 'staff' && session.can('staff.commissions')" class="font-medium text-ink">{{ t('reports.drill_staff') }}</li>
      </ul>
    </div>

    <AppCard :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th
                v-for="(col, i) in cols"
                :key="col.key"
                class="px-4 py-3 font-medium whitespace-nowrap"
                :class="i === 0 || col.kind === 'text' ? 'text-start' : 'text-end'"
              >
                {{ t(`reports.columns.${col.key}`) }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="(row, r) in report?.data ?? []"
              :key="r"
              :class="clickable ? 'cursor-pointer hover:bg-surface-muted/60' : ''"
              @click="clickable && open(row)"
            >
              <td
                v-for="(col, i) in cols"
                :key="col.key"
                class="px-4 py-2.5 whitespace-nowrap"
                :class="[
                  i === 0 || col.kind === 'text' ? 'text-start' : 'text-end tabular-nums',
                  col.kind !== 'text' && Number(row[col.key]) < 0 ? 'text-danger' : '',
                  col.key === 'code' ? 'font-mono text-xs' : '',
                ]"
              >
                {{ cell(row, col) }}
              </td>
            </tr>
            <tr v-if="!loading && report && !report.data.length">
              <td :colspan="cols.length" class="px-4 py-10 text-center text-ink-soft">{{ t('reports.empty') }}</td>
            </tr>
            <tr v-if="loading">
              <td :colspan="cols.length" class="px-4 py-10 text-center text-ink-soft">…</td>
            </tr>
          </tbody>
          <tfoot v-if="report?.data.length" class="border-t-2 border-line font-semibold">
            <tr>
              <td
                v-for="(col, i) in cols"
                :key="col.key"
                class="px-4 py-3 whitespace-nowrap"
                :class="i === 0 || col.kind === 'text' ? 'text-start' : 'text-end tabular-nums'"
              >
                {{ total(col, i) }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </AppCard>
    <p v-if="report && report.count > report.shown" class="mt-3 text-xs font-medium text-warning">
      {{ t('reports.shown', { shown: format.number(report.shown), count: format.number(report.count) }) }}
    </p>
    <p class="mt-3 text-xs text-ink-soft">
      {{ t('reports.in_sar') }}<template v-if="tab === 'vat'"> {{ t('reports.vat_note') }}</template>
    </p>
  </div>
</template>
