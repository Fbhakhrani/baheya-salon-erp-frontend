<script setup lang="ts">
import { unitName } from '@/modules/inventory/format'
import SortButton from '@/components/ui/SortButton.vue'
import ChatterButton from '@/modules/chatter/ChatterButton.vue'
import { Building2, Check, Search, X } from 'lucide-vue-next'
import { watchDebounced } from '@vueuse/core'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import CustodySettleDialog from '../components/CustodySettleDialog.vue'
import InternalIssueDialog from '../components/InternalIssueDialog.vue'
import InventoryTabs from '../components/InventoryTabs.vue'
import { custodyApi, type CustodyItem, type CustodyList, type CustodySettlement } from '../custodyApi'

/** Custody (عهدة): who holds which tools, kits and uniforms; settling them; approving salary charges. */
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { branches, load: loadBranches } = useBookingBranch()

const view = ref<'held' | 'charges'>(route.query.view === 'charges' ? 'charges' : 'held')
const filters = reactive({
  sort: '',
  status: 'held',
  branch_id: '',
  q: '',
  leaving: false,
  page: 1,
  per_page: 50,
})
const list = ref<CustodyList | null>(null)
const charges = ref<CustodySettlement[]>([])
const chargeStatus = ref<'pending' | 'approved' | 'rejected' | 'all'>('pending')
const loading = ref(false)
const settleItem = ref<CustodyItem | null>(null)
const settleOpen = ref(false)
const issueOpen = ref(false)

const local = (en: string | undefined | null, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''
const qty = (v: string) => format.number(Number(v))
const canSettle = computed(() => session.can('inventory.custody'))

async function load(): Promise<void> {
  loading.value = true
  try {
    list.value = await custodyApi.list({
      status: filters.status,
      branch_id: filters.branch_id || undefined,
      q: filters.q || undefined,
      leaving: filters.leaving || undefined,
      page: filters.page,
      per_page: filters.per_page,
      sort: filters.sort || undefined,
    })
  } finally {
    loading.value = false
  }
}
async function loadCharges(): Promise<void> {
  charges.value = await custodyApi.charges(chargeStatus.value)
}
function reload(): void {
  void load()
  if (view.value === 'charges') void loadCharges()
}

watch(
  () => [filters.status, filters.branch_id, filters.leaving, filters.sort],
  () => {
    filters.page = 1
    void load()
  },
)
watchDebounced(
  () => filters.q,
  () => {
    filters.page = 1
    void load()
  },
  { debounce: 250 },
)
watch(view, (v) => {
  void router.replace({ query: { ...route.query, view: v === 'held' ? undefined : v } })
  if (v === 'charges') void loadCharges()
})
watch(chargeStatus, loadCharges)

onMounted(async () => {
  await loadBranches()
  await load()
  if (view.value === 'charges') await loadCharges()
})

function settle(item: CustodyItem): void {
  settleItem.value = item
  settleOpen.value = true
}

// ---------- Deciding a salary charge ----------
interface Decision {
  open: boolean
  charge: CustodySettlement | null
  kind: 'approve' | 'reject'
  amount: string
  months: number
  note: string
  saving: boolean
  error: string
}
const decision = reactive<Decision>({
  open: false,
  charge: null,
  kind: 'approve',
  amount: '',
  months: 1,
  note: '',
  saving: false,
  error: '',
})
function decide(charge: CustodySettlement, kind: 'approve' | 'reject'): void {
  Object.assign(decision, {
    open: true,
    charge,
    kind,
    amount: charge.charge_amount ?? '',
    months: charge.months ?? 1,
    note: '',
    saving: false,
    error: '',
  })
}
async function saveDecision(): Promise<void> {
  if (!decision.charge) return
  decision.saving = true
  decision.error = ''
  try {
    await custodyApi.decide(decision.charge.id, {
      decision: decision.kind,
      note: decision.note.trim() || null,
      charge_amount: decision.kind === 'approve' ? Number(decision.amount) : null,
      months: decision.kind === 'approve' ? decision.months : null,
    })
    toast.success(t(decision.kind === 'approve' ? 'custody.approved_toast' : 'custody.rejected_toast'))
    decision.open = false
    reload()
  } catch (e) {
    const invalid = validationErrors(e)
    decision.error = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    decision.saving = false
  }
}

const statusTone: Record<string, 'warning' | 'success' | 'danger' | 'info'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
}
const monthLabel = (m: string | null) =>
  m ? new Date(`${m}T00:00:00`).toLocaleDateString(locale.value, { month: 'long', year: 'numeric' }) : ''
</script>

<template>
  <div>
    <PageHeader :title="t('nav.inventory')" />
    <InventoryTabs />

    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div class="inline-flex rounded-lg border border-line bg-surface p-0.5" role="tablist">
        <button
          v-for="v in ['held', 'charges'] as const"
          :key="v"
          type="button"
          role="tab"
          :aria-selected="view === v"
          class="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm"
          :class="view === v ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted'"
          @click="view = v"
        >
          {{ t(`custody.views.${v}`) }}
          <span
            v-if="v === 'charges' && list?.totals.pending_charges"
            class="rounded-full bg-warning px-1.5 text-xs leading-5 font-semibold text-white"
            >{{ list.totals.pending_charges }}</span
          >
        </button>
      </div>
      <AppButton v-if="session.can('inventory.issue')" :icon="Building2" @click="issueOpen = true">{{ t('custody.issue') }}</AppButton>
    </div>

    <!-- Who holds what -->
    <template v-if="view === 'held'">
      <div v-if="list" class="mb-4 grid gap-3 sm:grid-cols-3">
        <div class="rounded-(--radius-card) bg-surface p-4 shadow-(--shadow-card)">
          <p class="text-xs font-medium text-muted">{{ t('custody.totals.items') }}</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums">{{ format.number(list.totals.items) }}</p>
        </div>
        <div class="rounded-(--radius-card) bg-surface p-4 shadow-(--shadow-card)">
          <p class="text-xs font-medium text-muted">{{ t('custody.totals.employees') }}</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums">{{ format.number(list.totals.employees) }}</p>
        </div>
        <div class="rounded-(--radius-card) bg-surface p-4 shadow-(--shadow-card)">
          <p class="text-xs font-medium text-muted">{{ t('custody.totals.value_held') }}</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums" dir="ltr">{{ format.money(list.totals.value_held) }}</p>
        </div>
      </div>

      <AppCard class="mb-4">
        <div class="flex flex-wrap items-center gap-3">
          <label class="relative min-w-56 flex-1">
            <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              v-model="filters.q"
              type="search"
              class="h-10 w-full rounded-lg border border-line ps-9 pe-3"
              :placeholder="t('custody.search')"
              :aria-label="t('custody.search')"
            />
          </label>
          <select
            v-if="branches.length > 1"
            v-model="filters.branch_id"
            class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
            :aria-label="t('bookings.branch')"
          >
            <option value="">{{ t('custody.all_branches') }}</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
          </select>
          <div class="inline-flex rounded-lg border border-line p-0.5">
            <button
              v-for="s in ['held', 'settled', 'all'] as const"
              :key="s"
              type="button"
              class="rounded-md px-3 py-1.5 text-sm"
              :class="filters.status === s ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted'"
              @click="filters.status = s"
            >
              {{ t(`custody.statuses.${s}`) }}
            </button>
          </div>
          <label class="inline-flex items-center gap-2 text-sm">
            <input v-model="filters.leaving" type="checkbox" class="size-4 accent-(--color-primary)" />
            {{ t('custody.leaving_only') }}
          </label>
        </div>
      </AppCard>

      <AppCard :padded="false">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line bg-surface-muted text-xs text-muted">
              <tr>
                <th class="px-4 py-3 text-start font-medium">
                  <SortButton v-model:sort="filters.sort" by="employee" :label="t('custody.employee')" />
                </th>
                <th class="px-4 py-3 text-start font-medium">
                  <SortButton v-model:sort="filters.sort" by="item" :label="t('custody.item')" />
                </th>
                <th class="hidden px-4 py-3 text-start font-medium md:table-cell">
                  <SortButton v-model:sort="filters.sort" by="issued" :label="t('custody.issued')" />
                </th>
                <th class="px-4 py-3 text-end font-medium">
                  <SortButton v-model:sort="filters.sort" by="held" :label="t('custody.held')" />
                </th>
                <th class="hidden px-4 py-3 text-end font-medium sm:table-cell">
                  <SortButton v-model:sort="filters.sort" by="value" :label="t('custody.value')" />
                </th>
                <th class="px-4 py-3" />
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-if="list && !list.data.length">
                <td colspan="6" class="px-4 py-10 text-center text-muted">{{ t('custody.none') }}</td>
              </tr>
              <tr v-for="row in list?.data ?? []" :key="row.id" class="hover:bg-surface-muted/50">
                <td class="px-4 py-2.5">
                  <RouterLink
                    :to="{ name: 'people.employee', params: { id: row.employee.id }, query: { tab: 'custody' } }"
                    class="font-medium hover:underline"
                    >{{ local(row.employee.name_en, row.employee.name_ar) }}</RouterLink
                  >
                  <span class="block text-xs text-muted">
                    {{ row.employee.code
                    }}<template v-if="row.department"> · {{ local(row.department.name_en, row.department.name_ar) }}</template>
                    <template v-if="branches.length > 1"> · {{ local(row.branch.name_en, row.branch.name_ar) }}</template>
                  </span>
                  <AppBadge v-if="['notice', 'left'].includes(row.employee.status)" tone="danger" class="mt-1">{{
                    t(`custody.leaving.${row.employee.status}`)
                  }}</AppBadge>
                </td>
                <td class="px-4 py-2.5">
                  <span class="inline-flex items-center gap-1">
                    {{ local(row.product.name_en, row.product.name_ar) }}
                    <ChatterButton :id="row.id" type="custody_item" :title="local(row.product.name_en, row.product.name_ar)" />
                  </span>
                  <span class="block font-mono text-xs text-subtle">{{ row.product.code }}</span>
                </td>
                <td class="hidden px-4 py-2.5 whitespace-nowrap md:table-cell">
                  {{ format.date(row.issued_at) }}
                  <span class="block font-mono text-xs text-subtle">{{ row.issue_code }}</span>
                </td>
                <td class="px-4 py-2.5 text-end whitespace-nowrap tabular-nums">
                  {{ qty(row.held) }} <span class="text-xs text-muted">{{ unitName(row.product.unit, t) }}</span>
                  <span v-if="row.held !== row.quantity" class="block text-xs text-muted">{{
                    t('custody.of', { n: qty(row.quantity) })
                  }}</span>
                </td>
                <td class="hidden px-4 py-2.5 text-end tabular-nums sm:table-cell" dir="ltr">{{ format.money(row.value_held) }}</td>
                <td class="px-4 py-2.5 text-end whitespace-nowrap">
                  <AppBadge v-if="row.pending_charges" tone="warning" class="me-2">{{ t('custody.charge_pending') }}</AppBadge>
                  <AppButton v-if="row.status === 'held' && canSettle" size="sm" @click="settle(row)">{{ t('custody.settle') }}</AppButton>
                  <AppBadge v-else-if="row.status === 'settled'" tone="success">{{ t('custody.statuses.settled') }}</AppBadge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="list && list.meta.last_page > 1" class="border-t border-line px-4 py-3">
          <ListPager
            :meta="list.meta"
            @change="
              (p, n) => {
                filters.page = p
                filters.per_page = n
                load()
              }
            "
          />
        </div>
      </AppCard>
    </template>

    <!-- Salary charges -->
    <template v-else>
      <AppCard class="mb-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-muted">{{ t(`custody.policy.${list?.loss_handling ?? 'choose'}`) }}</p>
          <div class="inline-flex rounded-lg border border-line p-0.5">
            <button
              v-for="s in ['pending', 'approved', 'rejected', 'all'] as const"
              :key="s"
              type="button"
              class="rounded-md px-3 py-1.5 text-sm"
              :class="chargeStatus === s ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted'"
              @click="chargeStatus = s"
            >
              {{ t(`custody.charge_statuses.${s}`) }}
            </button>
          </div>
        </div>
      </AppCard>
      <AppCard :padded="false">
        <p v-if="!charges.length" class="px-4 py-10 text-center text-sm text-muted">{{ t('custody.no_charges') }}</p>
        <ul v-else class="divide-y divide-line">
          <li v-for="c in charges" :key="c.id" class="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm">
            <div class="min-w-0">
              <p class="font-medium">
                {{ local(c.item.employee.name_en, c.item.employee.name_ar) }}
                <span class="text-muted">· {{ local(c.item.product.name_en, c.item.product.name_ar) }} × {{ qty(c.quantity) }}</span>
              </p>
              <p class="text-xs text-muted">
                {{ t(`custody.conditions.${c.condition}`) }} · {{ c.notes }} · {{ c.code }} · {{ format.date(c.settled_at) }} ·
                {{ t('custody.asked_by', { name: c.settled_by }) }}
              </p>
              <p v-if="c.decision_note || c.decided_by" class="mt-0.5 text-xs text-muted">
                {{ c.decided_by }}<template v-if="c.decision_note">: “{{ c.decision_note }}”</template>
              </p>
              <p v-if="c.status === 'approved' && c.first_month" class="mt-0.5 text-xs text-muted">
                {{ t('custody.deducted_from', { month: monthLabel(c.first_month), n: c.months }, c.months ?? 1) }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-end tabular-nums">
                <span class="block font-semibold" dir="ltr">{{ format.money(c.charge_amount ?? c.value) }}</span>
                <span class="block text-xs text-muted">{{ t('custody.cost_was', { cost: format.money(c.value) }) }}</span>
              </span>
              <AppBadge :tone="statusTone[c.status] ?? 'info'">{{ t(`custody.charge_statuses.${c.status}`) }}</AppBadge>
              <template v-if="c.can_decide">
                <AppButton size="sm" variant="primary" :icon="Check" @click="decide(c, 'approve')">{{ t('custody.approve') }}</AppButton>
                <AppButton size="sm" :icon="X" @click="decide(c, 'reject')">{{ t('custody.reject') }}</AppButton>
              </template>
            </div>
          </li>
        </ul>
      </AppCard>
    </template>

    <CustodySettleDialog v-model:open="settleOpen" :item="settleItem" :loss-handling="list?.loss_handling ?? 'choose'" @settled="reload" />
    <InternalIssueDialog v-model:open="issueOpen" @issued="load" />

    <AppDialog
      v-model:open="decision.open"
      :title="t(decision.kind === 'approve' ? 'custody.approve_title' : 'custody.reject_title')"
      size="md"
    >
      <div v-if="decision.charge" class="grid gap-3 text-sm">
        <p class="text-muted">
          {{ local(decision.charge.item.employee.name_en, decision.charge.item.employee.name_ar) }} ·
          {{ local(decision.charge.item.product.name_en, decision.charge.item.product.name_ar) }}
        </p>
        <template v-if="decision.kind === 'approve'">
          <div class="grid grid-cols-2 gap-3">
            <label class="grid gap-1">
              <span class="text-xs font-medium text-ink-soft">{{ t('custody.charge_amount') }}</span>
              <input
                v-model="decision.amount"
                type="number"
                min="0"
                step="0.01"
                dir="ltr"
                class="h-10 rounded-lg border border-line px-3"
              />
            </label>
            <label class="grid gap-1">
              <span class="text-xs font-medium text-ink-soft">{{ t('custody.months') }}</span>
              <select v-model.number="decision.months" class="h-10 rounded-lg border border-line bg-surface px-3">
                <option v-for="m in 12" :key="m" :value="m">{{ t('custody.months_n', { n: m }, m) }}</option>
              </select>
            </label>
          </div>
          <p class="text-xs text-muted">{{ t('custody.approve_hint') }}</p>
        </template>
        <label class="grid gap-1">
          <span class="text-xs font-medium text-ink-soft"
            >{{ t('custody.decision_note') }}{{ decision.kind === 'reject' ? ' *' : '' }}</span
          >
          <textarea v-model="decision.note" rows="2" maxlength="500" class="rounded-lg border border-line px-3 py-2" />
        </label>
        <p v-if="decision.kind === 'reject'" class="text-xs text-muted">{{ t('custody.reject_hint') }}</p>
        <p v-if="decision.error" class="text-danger" role="alert">{{ decision.error }}</p>
      </div>
      <template #footer>
        <AppButton @click="decision.open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton
          :variant="decision.kind === 'approve' ? 'primary' : 'danger'"
          :loading="decision.saving"
          :disabled="decision.kind === 'reject' ? !decision.note.trim() : !(Number(decision.amount) > 0)"
          @click="saveDecision"
          >{{ t(decision.kind === 'approve' ? 'custody.approve' : 'custody.reject') }}</AppButton
        >
      </template>
    </AppDialog>
  </div>
</template>
