<script setup lang="ts">
import { unitName } from '@/modules/inventory/format'
import SortButton from '@/components/ui/SortButton.vue'
import { useSort } from '@/composables/useSort'
import { Building2, PackageCheck, Search } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import MaterialIssueDialog from '../components/MaterialIssueDialog.vue'
import InventoryTabs from '../components/InventoryTabs.vue'
import InternalIssueDialog from '../components/InternalIssueDialog.vue'
import { issuesApi, type IssueService, type UsageRow, type UsageTotals } from '../issuesApi'

/**
 * The store keeper's desk: the services invoiced today, and the materials issued from the
 * warehouse to the staff member for each. Stock leaves only when materials are issued.
 * The usage view compares what was issued with the services' recipes.
 */
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const { branches, load: loadBranches } = useBookingBranch()

const canIssue = computed(() => session.can('inventory.issue'))
const view = ref<'desk' | 'usage'>(canIssue.value ? 'desk' : 'usage')
const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const time = (value: string) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' }).format(new Date(value))
const qty = (value: string | number | null) => (value === null ? '—' : Number(value).toLocaleString('en', { maximumFractionDigits: 3 }))

// ---- The desk -------------------------------------------------------------------------------
const desk = reactive<{ date: string; branch_id: string; status: 'pending' | 'issued' | 'all'; q: string }>({
  date: iso(new Date()),
  branch_id: '',
  status: 'pending',
  q: '',
})
const services = ref<IssueService[]>([])
/** The services table's order, by a column heading. */
const { sort, sorted: shownServices } = useSort(services, {
  service: (s) => local(s.name_en, s.name_ar),
  staff: (s) => local(s.staff_en, s.staff_ar),
})
const counts = ref<Record<'all' | 'pending' | 'issued', number>>({ all: 0, pending: 0, issued: 0 })
const loadingDesk = ref(false)

async function loadDesk(): Promise<void> {
  loadingDesk.value = true
  try {
    const result = await issuesApi.services(desk)
    services.value = result.data
    counts.value = result.counts
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loadingDesk.value = false
  }
}

// ---- Issuing ------------------------------------------------------------------------------
const dialogOpen = ref(false)
const lineId = ref<string | null>(null)
const internalOpen = ref(false)
const stepTone: Record<string, string> = {
  in_service: 'bg-warning-soft text-warning',
  waiting: 'bg-info-soft text-info',
  arrived: 'bg-info-soft text-info',
  booked: 'bg-surface-muted text-ink-soft',
  confirmed: 'bg-surface-muted text-ink-soft',
  completed: 'bg-success-soft text-success',
}
function openService(service: IssueService): void {
  lineId.value = service.invoice_line_id
  dialogOpen.value = true
}

// ---- Usage against the recipes --------------------------------------------------------------
const today = new Date()
const usageFilters = reactive<{ from: string; to: string; branch_id: string; group: 'staff' | 'service' | 'product' }>({
  from: iso(new Date(today.getFullYear(), today.getMonth(), 1)),
  to: iso(today),
  branch_id: '',
  group: 'staff',
})
const usage = ref<{ data: UsageRow[]; totals: UsageTotals } | null>(null)
const usageRows = computed(() => usage.value?.data ?? [])
const { sort: usageSort, sorted: shownUsage } = useSort(usageRows, { name: (r) => local(r.name_en, r.name_ar) })
const loadingUsage = ref(false)

async function loadUsage(): Promise<void> {
  loadingUsage.value = true
  try {
    usage.value = await issuesApi.usage(usageFilters)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loadingUsage.value = false
  }
}

onMounted(() => {
  void loadBranches()
  if (view.value === 'desk') void loadDesk()
  else void loadUsage()
})
watch(
  () => ({ ...desk }),
  () => void loadDesk(),
  { deep: true },
)
watch(
  () => ({ ...usageFilters }),
  () => void loadUsage(),
  { deep: true },
)
watch(view, (v) => (v === 'desk' ? void loadDesk() : void loadUsage()))
</script>

<template>
  <div>
    <PageHeader :title="t('nav.inventory')" />
    <InventoryTabs />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <div class="inline-flex rounded-lg bg-surface-muted p-1 text-sm" role="tablist">
        <button
          v-if="canIssue"
          type="button"
          role="tab"
          :aria-selected="view === 'desk'"
          class="rounded-md px-3 py-1.5 font-medium"
          :class="view === 'desk' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft'"
          @click="view = 'desk'"
        >
          {{ t('issues.desk') }}
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="view === 'usage'"
          class="rounded-md px-3 py-1.5 font-medium"
          :class="view === 'usage' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft'"
          @click="view = 'usage'"
        >
          {{ t('issues.usage') }}
        </button>
      </div>
    </div>

    <!-- The desk -->
    <template v-if="view === 'desk'">
      <AppCard class="mb-4">
        <div class="flex flex-wrap items-end gap-3 text-sm">
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('issues.date') }}</span>
            <input v-model="desk.date" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
          </label>
          <label v-if="branches.length > 1" class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('bookings.branch') }}</span>
            <select v-model="desk.branch_id" class="h-10 rounded-lg border border-line bg-surface px-3">
              <option value="">{{ t('reports.all_branches') }}</option>
              <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
            </select>
          </label>
          <label class="relative grid flex-1 gap-1" style="min-width: 14rem">
            <span class="text-xs text-ink-soft">{{ t('issues.search') }}</span>
            <Search class="pointer-events-none absolute start-3 bottom-3 size-4 text-subtle" />
            <input
              v-model.lazy="desk.q"
              type="search"
              class="h-10 rounded-lg border border-line bg-surface ps-9 pe-3"
              :placeholder="t('issues.search_hint')"
            />
          </label>
          <AppButton :icon="Building2" @click="internalOpen = true">{{ t('issues.internal') }}</AppButton>
          <div class="inline-flex rounded-lg border border-line p-0.5">
            <button
              v-for="s in ['pending', 'issued', 'all'] as const"
              :key="s"
              type="button"
              class="rounded-md px-3 py-1.5"
              :class="desk.status === s ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'"
              @click="desk.status = s"
            >
              {{ t(`issues.status.${s}`) }} <span class="tabular-nums opacity-80">{{ counts[s] }}</span>
            </button>
          </div>
        </div>
      </AppCard>

      <AppCard :padded="false">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="step" :label="t('issues.step')" /></th>
                <th class="px-4 py-3 text-start font-medium">
                  <SortButton v-model:sort="sort" by="issued_at" :label="t('issues.time')" />
                </th>
                <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="code" :label="t('issues.invoice')" /></th>
                <th class="px-4 py-3 text-start font-medium">
                  <SortButton v-model:sort="sort" by="service" :label="t('issues.service')" />
                </th>
                <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="staff" :label="t('issues.staff')" /></th>
                <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="client" :label="t('issues.client')" /></th>
                <th class="px-4 py-3 text-end font-medium">
                  <SortButton v-model:sort="sort" by="issued_value" :label="t('issues.issued_value')" />
                </th>
                <th class="px-4 py-3" />
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="s in shownServices" :key="s.invoice_line_id" class="hover:bg-surface-muted/60">
                <td class="px-4 py-2.5 whitespace-nowrap">
                  <span v-if="s.step" class="rounded px-1.5 py-0.5 text-xs font-medium" :class="stepTone[s.step] ?? 'bg-surface-muted'">
                    <template v-if="s.queue_number">#{{ s.queue_number }} · </template>{{ t(`bookings.statuses.${s.step}`) }}
                  </span>
                </td>
                <td class="px-4 py-2.5 whitespace-nowrap tabular-nums" dir="ltr">{{ time(s.issued_at) }}</td>
                <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ s.code }}</td>
                <td class="px-4 py-2.5">
                  {{ local(s.name_en, s.name_ar) }}
                  <span v-if="Number(s.quantity) > 1" class="text-muted">× {{ s.quantity }}</span>
                  <span v-if="s.refunded" class="ms-1 rounded bg-warning-soft px-1.5 text-xs text-warning">{{ t('issues.refunded') }}</span>
                  <span v-if="!s.recipe_items" class="ms-1 text-xs text-subtle">{{ t('issues.no_recipe') }}</span>
                </td>
                <td class="px-4 py-2.5">{{ local(s.staff_en, s.staff_ar) || '—' }}</td>
                <td class="px-4 py-2.5">{{ s.client || '—' }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">
                  <span v-if="s.no_materials" class="text-xs text-info">{{ t('issues.none_used_badge') }}</span>
                  <span v-else-if="s.issues" class="inline-flex items-center gap-1 text-success"
                    ><PackageCheck class="size-4" />{{ format.money(s.issued_value) }}</span
                  >
                  <span v-else class="text-muted">{{ t('issues.status.pending') }}</span>
                </td>
                <td class="px-4 py-2.5 text-end">
                  <AppButton size="sm" :variant="s.issues ? 'secondary' : 'primary'" @click="openService(s)">
                    {{ s.issues ? t('issues.view') : t('issues.issue') }}
                  </AppButton>
                </td>
              </tr>
              <tr v-if="!loadingDesk && !services.length">
                <td colspan="8" class="px-4 py-10 text-center text-ink-soft">{{ t('issues.empty') }}</td>
              </tr>
              <tr v-if="loadingDesk">
                <td colspan="8" class="px-4 py-10 text-center"><AppSpinner class="mx-auto text-muted" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>
    </template>

    <!-- Usage against the recipes -->
    <template v-else>
      <AppCard class="mb-4">
        <div class="flex flex-wrap items-end gap-3 text-sm">
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
            <input
              v-model="usageFilters.from"
              type="date"
              class="h-10 rounded-lg border border-line bg-surface px-3"
              :max="usageFilters.to"
            />
          </label>
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
            <input
              v-model="usageFilters.to"
              type="date"
              class="h-10 rounded-lg border border-line bg-surface px-3"
              :min="usageFilters.from"
            />
          </label>
          <label v-if="branches.length > 1" class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('bookings.branch') }}</span>
            <select v-model="usageFilters.branch_id" class="h-10 rounded-lg border border-line bg-surface px-3">
              <option value="">{{ t('reports.all_branches') }}</option>
              <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
            </select>
          </label>
          <label class="grid gap-1">
            <span class="text-xs text-ink-soft">{{ t('reports.group.label') }}</span>
            <select v-model="usageFilters.group" class="h-10 rounded-lg border border-line bg-surface px-3">
              <option v-for="g in ['staff', 'service', 'product']" :key="g" :value="g">{{ t(`issues.by.${g}`) }}</option>
            </select>
          </label>
        </div>
        <p class="mt-3 text-xs text-ink-soft">{{ t('issues.usage_hint') }}</p>
      </AppCard>
      <AppCard :padded="false">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium">
                  <SortButton v-model:sort="usageSort" by="name" :label="t(`issues.by.${usageFilters.group}`)" />
                </th>
                <th class="px-4 py-3 text-end font-medium">
                  <SortButton v-model:sort="usageSort" by="services" :label="t('issues.services')" />
                </th>
                <template v-if="usageFilters.group === 'product'">
                  <th class="px-4 py-3 text-end font-medium">
                    <SortButton v-model:sort="usageSort" by="quantity" :label="t('issues.quantity')" />
                  </th>
                  <th class="px-4 py-3 text-end font-medium">
                    <SortButton v-model:sort="usageSort" by="standard_quantity" :label="t('issues.standard_quantity')" />
                  </th>
                </template>
                <th class="px-4 py-3 text-end font-medium">
                  <SortButton v-model:sort="usageSort" by="value" :label="t('issues.value')" />
                </th>
                <th class="px-4 py-3 text-end font-medium">
                  <SortButton v-model:sort="usageSort" by="standard_value" :label="t('issues.standard_value')" />
                </th>
                <th class="px-4 py-3 text-end font-medium">
                  <SortButton v-model:sort="usageSort" by="difference" :label="t('issues.difference')" />
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="(r, i) in shownUsage" :key="r.key ?? i">
                <td class="px-4 py-2.5">
                  {{ local(r.name_en, r.name_ar) || (usageFilters.group === 'service' ? t('issues.internal_use') : '—') }}
                </td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ format.number(r.services) }}</td>
                <template v-if="usageFilters.group === 'product'">
                  <td class="px-4 py-2.5 text-end tabular-nums">{{ qty(r.quantity) }} {{ unitName(r.unit, t) }}</td>
                  <td class="px-4 py-2.5 text-end tabular-nums">{{ qty(r.standard_quantity) }} {{ unitName(r.unit, t) }}</td>
                </template>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ format.money(r.value) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ format.money(r.standard_value) }}</td>
                <td
                  class="px-4 py-2.5 text-end tabular-nums"
                  :class="Number(r.difference) > 0 ? 'text-danger' : Number(r.difference) < 0 ? 'text-success' : ''"
                >
                  {{ format.money(r.difference) }}
                </td>
              </tr>
              <tr v-if="!loadingUsage && usage && !usage.data.length">
                <td colspan="8" class="px-4 py-10 text-center text-ink-soft">{{ t('issues.usage_empty') }}</td>
              </tr>
              <tr v-if="loadingUsage">
                <td colspan="8" class="px-4 py-10 text-center"><AppSpinner class="mx-auto text-muted" /></td>
              </tr>
            </tbody>
            <tfoot v-if="usage?.data.length" class="border-t-2 border-line font-semibold">
              <tr>
                <td class="px-4 py-3">{{ t('reports.total') }}</td>
                <td class="px-4 py-3 text-end tabular-nums">{{ format.number(usage.totals.services) }}</td>
                <td v-if="usageFilters.group === 'product'" colspan="2" />
                <td class="px-4 py-3 text-end tabular-nums">{{ format.money(usage.totals.value) }}</td>
                <td class="px-4 py-3 text-end tabular-nums">{{ format.money(usage.totals.standard_value) }}</td>
                <td class="px-4 py-3 text-end tabular-nums">{{ format.money(usage.totals.difference) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </AppCard>
    </template>

    <MaterialIssueDialog v-model:open="dialogOpen" :invoice-line-id="lineId" @changed="loadDesk" />
    <InternalIssueDialog v-model:open="internalOpen" @issued="loadDesk" />
  </div>
</template>
