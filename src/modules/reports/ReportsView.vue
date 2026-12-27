<script setup lang="ts">
import { Download } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { reportsApi, type Report, type ReportName } from './api'
import { reportColumns } from './columns'
import CommissionHelp from './components/CommissionHelp.vue'
import ReportFiltersCard from './components/ReportFiltersCard.vue'
import { iso } from './period'
import { useReportCells } from './useReportCells'
import { useReportFilters } from './useReportFilters'

/**
 * Sales reports: by period, payment method, staff member (with every commission line), item,
 * client and invoice, and the VAT figures. Every report can be narrowed by the same filters.
 */
const { t } = useI18n()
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

const state = useReportFilters(tab)
const { preset, filters, picked, query } = state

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
const cols = computed(() => reportColumns(filters.group)[tab.value])
const { cell, total } = useReportCells(tab, filters, report)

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

    <ReportFiltersCard :state="state" :branches="branches" :groupable="tab === 'sales'" />

    <CommissionHelp
      v-if="tab === 'staff' || tab === 'commission'"
      class="mb-4"
      :can-drill="tab === 'staff' && session.can('staff.commissions')"
    />

    <AppCard :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th
                v-for="(col, i) in cols"
                :key="col.key"
                class="px-3 py-3 align-bottom font-medium"
                :class="i === 0 || col.kind === 'text' ? 'text-start whitespace-nowrap' : 'min-w-20 text-end leading-tight'"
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
                class="px-3 py-2.5 whitespace-nowrap"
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
                class="px-3 py-3 whitespace-nowrap"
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
      {{ tab === 'vat' ? `${t('reports.in_sar')} ${t('reports.vat_note')}` : t('reports.in_sar') }}
    </p>
  </div>
</template>
