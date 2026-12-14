<script setup lang="ts">
import { Download } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { reportsApi, type Report, type ReportFilters, type ReportName } from './api'

/** Sales reports by day, payment method, staff member and item, and the VAT figures. */
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const { branches, load: loadBranches } = useBookingBranch()

const tabs: ReportName[] = ['sales', 'payments', 'staff', 'items', 'vat']
const tab = ref<ReportName>('sales')
const iso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = new Date()
const filters = reactive<ReportFilters>({
  from: iso(new Date(today.getFullYear(), today.getMonth(), 1)),
  to: iso(today),
  branch_id: '',
  kind: '',
})
const report = ref<Report | null>(null)
/** Amounts without the currency, so wide reports fit; the page says they are in SAR. */
const amount = (v: number): string =>
  new Intl.NumberFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    v,
  )
const loading = ref(false)
const downloading = ref(false)

type Col = { key: string; kind?: 'money' | 'count' | 'text' | 'percent' }
/** The columns of each report; the first one is the row's label. */
const columns: Record<ReportName, Col[]> = {
  sales: [
    { key: 'day', kind: 'text' },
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
  vat: [
    { key: 'vat_rate', kind: 'text' },
    { key: 'sales_net' },
    { key: 'sales_vat' },
    { key: 'refunds_net' },
    { key: 'refunds_vat' },
    { key: 'net' },
    { key: 'vat' },
  ],
}
const cols = computed(() => columns[tab.value])

async function load(): Promise<void> {
  loading.value = true
  try {
    report.value = await reportsApi.get(tab.value, filters)
  } catch {
    toast.error(t('common.something_wrong'))
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  void loadBranches()
  void load()
})
watch([tab, () => ({ ...filters })], () => {
  report.value = null
  void load()
})

async function download(): Promise<void> {
  downloading.value = true
  try {
    await reportsApi.csv(tab.value, filters)
  } finally {
    downloading.value = false
  }
}

function cell(row: Record<string, string | number | null>, col: Col): string {
  if (col.key === 'name') return String((locale.value === 'ar' && row.name_ar) || row.name_en || '')
  if (col.key === 'method') return t(`pos.methods.${row.method}`)
  if (col.key === 'kind') return t(`reports.kinds.${row.kind}`)
  if (col.key === 'day') return format.date(String(row.day))
  if (col.key === 'vat_rate') return `${Number(row.vat_rate)}%`
  const v = row[col.key]
  if (v === null || v === undefined) return '—'
  if (col.kind === 'percent') return `${v}%`
  if (col.kind === 'count') return String(v)
  return amount(Number(v))
}
function total(col: Col, i: number): string {
  if (i === 0) return t('reports.total')
  const v = report.value?.totals[col.key]
  if (v === undefined) return ''
  return col.kind === 'count' ? String(v) : amount(Number(v))
}
</script>

<template>
  <div>
    <PageHeader :title="t('reports.title')">
      <template #actions>
        <AppButton :icon="Download" :loading="downloading" :disabled="!report?.data.length" @click="download">{{
          t('reports.csv')
        }}</AppButton>
      </template>
    </PageHeader>

    <div class="mb-4 flex flex-wrap items-end gap-3">
      <nav class="flex flex-wrap gap-1 rounded-lg bg-surface-muted p-1" role="tablist">
        <button
          v-for="name in tabs"
          :key="name"
          type="button"
          role="tab"
          :aria-selected="tab === name"
          class="rounded-md px-3 py-1.5 text-sm font-medium"
          :class="tab === name ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink'"
          @click="tab = name"
        >
          {{ t(`reports.tabs.${name}`) }}
        </button>
      </nav>
      <div class="ms-auto flex flex-wrap items-end gap-2 text-sm">
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
          <input v-model="filters.from" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" :max="filters.to" />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
          <input v-model="filters.to" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" :min="filters.from" />
        </label>
        <label v-if="branches.length > 1" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('bookings.branch') }}</span>
          <select v-model="filters.branch_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('reports.all_branches') }}</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ (locale === 'ar' && b.name_ar) || b.name_en }}</option>
          </select>
        </label>
        <label v-if="tab === 'items'" class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.columns.kind') }}</span>
          <select v-model="filters.kind" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('reports.all_kinds') }}</option>
            <option v-for="k in ['service', 'product', 'gift_card', 'package', 'wallet_topup']" :key="k" :value="k">
              {{ t(`reports.kinds.${k}`) }}
            </option>
          </select>
        </label>
      </div>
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
            <tr v-for="(row, r) in report?.data ?? []" :key="r">
              <td
                v-for="(col, i) in cols"
                :key="col.key"
                class="px-4 py-2.5 whitespace-nowrap"
                :class="[
                  i === 0 || col.kind === 'text' ? 'text-start' : 'text-end tabular-nums',
                  col.kind !== 'text' && Number(row[col.key]) < 0 ? 'text-danger' : '',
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
                {{ col.kind === 'text' && i > 0 ? '' : total(col, i) }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </AppCard>
    <p class="mt-3 text-xs text-ink-soft">
      {{ t('reports.in_sar') }}<template v-if="tab === 'vat'"> {{ t('reports.vat_note') }}</template>
    </p>
  </div>
</template>
