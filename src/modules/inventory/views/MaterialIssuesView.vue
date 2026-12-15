<script setup lang="ts">
import { PackageCheck, Plus, Search, Trash2, Undo2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import ProductPicker from '../components/ProductPicker.vue'
import InventoryTabs from '../components/InventoryTabs.vue'
import { issuesApi, type IssueService, type IssueServiceDetail, type MaterialIssue, type UsageRow, type UsageTotals } from '../issuesApi'
import type { Product } from '@/types/api'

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

// ---- Issuing --------------------------------------------------------------------------------
type Row = {
  product_id: string
  code: string
  name_en: string
  name_ar: string | null
  unit: string
  quantity: string
  on_hand: string | null
  standard: string | null
}
const dialogOpen = ref(false)
const detail = ref<IssueServiceDetail | null>(null)
const rows = ref<Row[]>([])
const notes = ref('')
const saving = ref(false)
const errors = ref<string>('')

async function openService(service: IssueService): Promise<void> {
  detail.value = null
  rows.value = []
  notes.value = ''
  errors.value = ''
  dialogOpen.value = true
  try {
    detail.value = await issuesApi.service(service.invoice_line_id)
    // The recipe is the suggestion; the store keeper changes what is actually handed over.
    if (!detail.value.issues.some((i) => i.status === 'issued')) {
      rows.value = detail.value.suggested.map((s) => ({ ...s, quantity: String(Number(s.quantity)), standard: s.quantity }))
    }
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
    dialogOpen.value = false
  }
}

function addProduct(product: Product): void {
  if (rows.value.some((r) => r.product_id === product.id)) return
  rows.value.push({
    product_id: product.id,
    code: product.code,
    name_en: product.name_en,
    name_ar: product.name_ar ?? null,
    unit: product.unit,
    quantity: '',
    on_hand: null,
    standard: null,
  })
}

const issueTotal = computed(() => rows.value.filter((r) => Number(r.quantity) > 0).length)

async function issue(): Promise<void> {
  if (!detail.value) return
  const lines = rows.value.filter((r) => Number(r.quantity) > 0).map((r) => ({ product_id: r.product_id, quantity: Number(r.quantity) }))
  if (!lines.length) {
    errors.value = t('issues.nothing_to_issue')
    return
  }
  saving.value = true
  errors.value = ''
  try {
    const done = await issuesApi.issue({ invoice_line_id: detail.value.invoice_line_id, notes: notes.value || undefined, lines })
    toast.success(t('issues.issued_toast', { code: done.code }))
    dialogOpen.value = false
    void loadDesk()
  } catch (error) {
    errors.value = errorMessage(error, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}

async function cancelIssue(item: MaterialIssue): Promise<void> {
  if (!detail.value || !window.confirm(t('issues.cancel_confirm', { code: item.code }))) return
  try {
    await issuesApi.cancel(item.id)
    toast.success(t('issues.cancelled_toast'))
    detail.value = await issuesApi.service(detail.value.invoice_line_id)
    void loadDesk()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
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
                <th class="px-4 py-3 text-start font-medium">{{ t('issues.time') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('issues.invoice') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('issues.service') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('issues.staff') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('issues.client') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('issues.issued_value') }}</th>
                <th class="px-4 py-3" />
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="s in services" :key="s.invoice_line_id" class="hover:bg-surface-muted/60">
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
                  <span v-if="s.issues" class="inline-flex items-center gap-1 text-success"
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
                <td colspan="7" class="px-4 py-10 text-center text-ink-soft">{{ t('issues.empty') }}</td>
              </tr>
              <tr v-if="loadingDesk">
                <td colspan="7" class="px-4 py-10 text-center"><AppSpinner class="mx-auto text-muted" /></td>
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
                <th class="px-4 py-3 text-start font-medium">{{ t(`issues.by.${usageFilters.group}`) }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('issues.services') }}</th>
                <template v-if="usageFilters.group === 'product'">
                  <th class="px-4 py-3 text-end font-medium">{{ t('issues.quantity') }}</th>
                  <th class="px-4 py-3 text-end font-medium">{{ t('issues.standard_quantity') }}</th>
                </template>
                <th class="px-4 py-3 text-end font-medium">{{ t('issues.value') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('issues.standard_value') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('issues.difference') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="(r, i) in usage?.data ?? []" :key="r.key ?? i">
                <td class="px-4 py-2.5">{{ local(r.name_en, r.name_ar) || '—' }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ format.number(r.services) }}</td>
                <template v-if="usageFilters.group === 'product'">
                  <td class="px-4 py-2.5 text-end tabular-nums">{{ qty(r.quantity) }} {{ r.unit }}</td>
                  <td class="px-4 py-2.5 text-end tabular-nums">{{ qty(r.standard_quantity) }} {{ r.unit }}</td>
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
                <td colspan="7" class="px-4 py-10 text-center text-ink-soft">{{ t('issues.usage_empty') }}</td>
              </tr>
              <tr v-if="loadingUsage">
                <td colspan="7" class="px-4 py-10 text-center"><AppSpinner class="mx-auto text-muted" /></td>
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

    <!-- Issuing for one service -->
    <AppDialog v-model:open="dialogOpen" :title="detail ? local(detail.name_en, detail.name_ar) : t('issues.issue')" size="lg">
      <div v-if="!detail" class="grid place-items-center py-10"><AppSpinner class="text-muted" /></div>
      <div v-else class="grid gap-5 text-sm">
        <dl class="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
          <div>
            <dt class="text-xs text-muted">{{ t('issues.invoice') }}</dt>
            <dd class="font-mono text-xs">{{ detail.invoice.code }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('issues.staff') }}</dt>
            <dd>{{ detail.staff ? local(detail.staff.name_en, detail.staff.name_ar) : '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('issues.client') }}</dt>
            <dd>{{ detail.client || '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('issues.warehouse') }}</dt>
            <dd>{{ detail.warehouse ? local(detail.warehouse.name_en, detail.warehouse.name_ar) : '—' }}</dd>
          </div>
        </dl>

        <!-- Issued before -->
        <div
          v-for="item in detail.issues"
          :key="item.id"
          class="rounded-lg border border-line"
          :class="item.status === 'cancelled' ? 'opacity-60' : ''"
        >
          <div class="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
            <span class="font-mono text-xs">{{ item.code }}</span>
            <span class="text-xs text-muted">{{ format.date(item.issued_at) }} {{ time(item.issued_at) }} · {{ item.issued_by }}</span>
            <span v-if="item.status === 'cancelled'" class="rounded bg-surface-muted px-1.5 text-xs">{{ t('issues.cancelled') }}</span>
            <span class="ms-auto font-medium tabular-nums">{{ format.money(item.value) }}</span>
            <AppButton v-if="item.status === 'issued' && canIssue" size="sm" variant="ghost" :icon="Undo2" @click="cancelIssue(item)">{{
              t('issues.cancel')
            }}</AppButton>
          </div>
          <ul class="divide-y divide-line">
            <li v-for="l in item.lines" :key="l.product_id" class="flex items-center gap-3 px-3 py-1.5">
              <span class="flex-1">{{ local(l.name_en, l.name_ar) }}</span>
              <span class="tabular-nums">{{ qty(l.quantity) }} {{ l.unit }}</span>
              <span v-if="l.standard_quantity !== null" class="w-32 text-end text-xs text-muted tabular-nums"
                >{{ t('issues.recipe') }}: {{ qty(l.standard_quantity) }}</span
              >
              <span v-else class="w-32 text-end text-xs text-muted">{{ t('issues.not_in_recipe') }}</span>
            </li>
          </ul>
        </div>

        <!-- What to issue now -->
        <div>
          <h3 class="mb-2 font-semibold">
            {{ detail.issues.some((i) => i.status === 'issued') ? t('issues.issue_more') : t('issues.to_issue') }}
          </h3>
          <p v-if="!detail.suggested.length && !rows.length" class="mb-2 text-xs text-muted">{{ t('issues.no_recipe_hint') }}</p>
          <table v-if="rows.length" class="mb-3 w-full">
            <thead class="text-xs text-muted">
              <tr>
                <th class="py-1 text-start font-medium">{{ t('issues.product') }}</th>
                <th class="py-1 text-end font-medium">{{ t('issues.recipe') }}</th>
                <th class="py-1 text-end font-medium">{{ t('issues.on_hand') }}</th>
                <th class="w-36 py-1 text-end font-medium">{{ t('issues.quantity') }}</th>
                <th class="w-8" />
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="(r, i) in rows" :key="r.product_id">
                <td class="py-1.5">
                  {{ local(r.name_en, r.name_ar) }} <span class="font-mono text-xs text-subtle">{{ r.code }}</span>
                </td>
                <td class="py-1.5 text-end text-muted tabular-nums">{{ r.standard !== null ? `${qty(r.standard)} ${r.unit}` : '—' }}</td>
                <td
                  class="py-1.5 text-end tabular-nums"
                  :class="r.on_hand !== null && Number(r.on_hand) < Number(r.quantity || 0) ? 'text-danger' : 'text-muted'"
                >
                  {{ r.on_hand !== null ? `${qty(r.on_hand)} ${r.unit}` : '—' }}
                </td>
                <td class="py-1.5 text-end">
                  <div class="inline-flex items-center gap-1">
                    <input
                      v-model="r.quantity"
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      class="h-9 w-24 rounded-lg border border-line px-2 text-end"
                      :aria-label="t('issues.quantity')"
                    />
                    <span class="w-8 text-start text-xs text-muted">{{ r.unit }}</span>
                  </div>
                </td>
                <td class="py-1.5 text-end">
                  <button
                    type="button"
                    class="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-muted"
                    :aria-label="t('issues.remove')"
                    @click="rows.splice(i, 1)"
                  >
                    <Trash2 class="size-4" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="flex items-center gap-2">
            <Plus class="size-4 text-muted" />
            <div class="flex-1">
              <ProductPicker
                :filters="['active', 'used_in_services']"
                :exclude="rows.map((r) => r.product_id)"
                :placeholder="t('issues.add_product')"
                @pick="addProduct"
              />
            </div>
          </div>
          <textarea
            v-model="notes"
            rows="2"
            maxlength="500"
            class="mt-3 w-full rounded-lg border border-line px-3 py-2"
            :placeholder="t('issues.notes')"
          />
          <p v-if="errors" class="mt-2 text-sm text-danger" role="alert">{{ errors }}</p>
        </div>
      </div>
      <template #footer>
        <AppButton @click="dialogOpen = false">{{ t('common.close') }}</AppButton>
        <AppButton
          v-if="detail && canIssue"
          variant="primary"
          :icon="PackageCheck"
          :loading="saving"
          :disabled="!issueTotal"
          @click="issue"
        >
          {{ t('issues.issue_now', { count: issueTotal }, issueTotal) }}
        </AppButton>
      </template>
    </AppDialog>
  </div>
</template>
