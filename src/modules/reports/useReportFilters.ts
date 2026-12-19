import { computed, reactive, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Localized } from '@/components/search/types'
import { reportsApi, type LookupField, type ReportFilters, type ReportName, type SalesGroup } from './api'
import { presetRange, type Preset } from './period'

/**
 * The filters of the reports: the period (a preset, or dates typed by hand), the branch, how sales
 * are grouped, and filters by staff, client, cashier, category, kind of item, payment method and
 * document type. Each report takes only the filters that make sense on it.
 */
export function useReportFilters(tab: Ref<ReportName>) {
  const { t } = useI18n()

  const preset = ref<Preset>('this_month')
  const [startFrom, startTo] = presetRange('this_month') as [string, string]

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

  return {
    preset,
    setDate,
    picked,
    kinds,
    methods,
    filters,
    shows,
    kindLookup,
    methodLookup,
    lookup,
    showFilters,
    activeCount,
    clearFilters,
    query,
  }
}

export type ReportFiltersState = ReturnType<typeof useReportFilters>
