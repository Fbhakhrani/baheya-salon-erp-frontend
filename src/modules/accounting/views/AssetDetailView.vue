<script setup lang="ts">
import { Archive, ArrowLeftRight, Pencil, Printer, SearchX, Trash2, Undo2, UserPlus } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { errorMessage } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import AssetChargesCard from '../components/assets/AssetChargesCard.vue'
import AssetDisposeDialog from '../components/assets/AssetDisposeDialog.vue'
import AssetFormDialog from '../components/assets/AssetFormDialog.vue'
import AssetMoveDialog from '../components/assets/AssetMoveDialog.vue'
import AssetMaintenanceCard from '../components/maintenance/AssetMaintenanceCard.vue'
import {
  accountingApi,
  type AccountRef,
  type AssetCategory,
  type AssetMovement,
  type AssetMoveMode,
  type CostCenter,
  type FixedAssetDetail,
} from '../api'
import { useBooks } from '../shared'

/**
 * One asset: what it is, where it is or who holds it, every handover and move, and the
 * depreciation booked. What can be done depends on where it is: handed over, taken back, moved,
 * disposed of, or (entered by mistake) deleted.
 */
const props = defineProps<{ id: string }>()
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const router = useRouter()
const { local, amount, life } = useBooks()
const canManage = computed(() => session.can('accounting.manage'))

const asset = ref<FixedAssetDetail | null>(null)
const categories = ref<AssetCategory[]>([])
const accounts = ref<AccountRef[]>([])
const costCenters = ref<CostCenter[]>([])

async function load(): Promise<void> {
  try {
    asset.value = await accountingApi.fixedAsset(props.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

onMounted(async () => {
  await load()
  const register = await accountingApi.fixedAssets().catch(() => null)
  categories.value = register?.categories ?? []
  accounts.value = register?.accounts ?? []
  costCenters.value = await accountingApi.costCenters().catch(() => [])
})

const active = computed(() => asset.value?.status === 'active')
const held = computed(() => !!asset.value?.employee_id)
const deletable = computed(() => active.value && !held.value && !asset.value?.bought && Number(asset.value?.depreciated) === 0)
const statusTone = computed(() => (active.value ? (held.value ? 'info' : 'success') : 'neutral'))
/** Being repaired (an approved job), or a problem waiting for approval. */
const repairText = computed(() => (asset.value?.maintenance ? t(`maintenance.asset_state.${asset.value.maintenance}`) : ''))
const repairsAdded = computed(() => (asset.value ? Number(asset.value.total_cost) - Number(asset.value.cost) : 0))
const statusText = computed(() => {
  const a = asset.value
  if (!a) return ''
  if (a.status === 'disposed') return t(a.lost ? 'assets.lost.on' : 'assets.disposed_on', { date: format.date(a.disposed_on ?? '') })
  if (a.status === 'returned') return t('assets.returned_on', { date: format.date(a.disposed_on ?? '') })
  return held.value ? t('assets.status.held') : t('assets.status.in_store')
})

const formOpen = ref(false)
const disposeOpen = ref(false)
const disposeLost = ref(false)

/** A handover from a request is noted as its reference ("Request AR-00004"): shown in the reader's language. */
function noteOf(notes: string): string {
  const request = /^Request (AR-\d+)$/.exec(notes)
  return request ? t('assets.history_request', { code: request[1] }) : notes
}
function startDispose(lost: boolean): void {
  disposeLost.value = lost
  disposeOpen.value = true
}
const moveOpen = ref(false)
const moveMode = ref<AssetMoveMode>('assign')
function startMove(mode: AssetMoveMode): void {
  moveMode.value = mode
  moveOpen.value = true
}

async function remove(): Promise<void> {
  if (!asset.value || !(await ask.confirm(t('assets.delete_confirm', { code: asset.value.code })))) return
  try {
    await accountingApi.deleteFixedAsset(asset.value.id)
    await router.push({ name: 'accounting.assets' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

const print = (name: string, query: Record<string, string>) => window.open(router.resolve({ name, query }).href, '_blank')
/** The latest handover to an employee, for its signed form. */
const lastHandover = computed(() => [...(asset.value?.movements ?? [])].reverse().find((m) => m.kind === 'assign'))
const placeOf = (m: AssetMovement, side: 'from' | 'to') => {
  const employee = side === 'from' ? m.from_employee : m.to_employee
  const warehouse = side === 'from' ? m.from_warehouse : m.to_warehouse
  return employee ? local(employee.name_en, employee.name_ar) : warehouse ? local(warehouse.name_en, warehouse.name_ar) : '—'
}
</script>

<template>
  <div>
    <PageHeader :title="asset ? `${asset.code} · ${local(asset.name_en, asset.name_ar)}` : t('assets.asset')">
      <template v-if="asset" #actions>
        <AppButton :icon="Printer" @click="print('print.asset-labels', { ids: asset.id })">{{ t('assets.labels.one') }}</AppButton>
        <AppButton
          v-if="lastHandover"
          :icon="Printer"
          @click="print('print.asset-handover', { asset: asset.id, movement: lastHandover.id })"
          >{{ t('assets.handover.print') }}</AppButton
        >
        <template v-if="canManage && active">
          <AppButton :icon="Pencil" @click="formOpen = true">{{ t('common.edit') }}</AppButton>
          <AppButton v-if="!held" variant="primary" :icon="UserPlus" @click="startMove('assign')">{{ t('assets.move.assign') }}</AppButton>
          <AppButton v-else variant="primary" :icon="Undo2" @click="startMove('return')">{{ t('assets.move.return') }}</AppButton>
          <AppButton v-if="held" :icon="UserPlus" @click="startMove('assign')">{{ t('assets.move.reassign') }}</AppButton>
          <AppButton v-if="!held" :icon="ArrowLeftRight" @click="startMove('move')">{{ t('assets.move.move') }}</AppButton>
          <AppButton v-if="!held" variant="danger" :icon="Archive" @click="startDispose(false)">{{ t('assets.dispose') }}</AppButton>
          <AppButton variant="danger" :icon="SearchX" @click="startDispose(true)">{{ t('assets.lost.title') }}</AppButton>
          <AppButton v-if="deletable" variant="danger" :icon="Trash2" @click="remove">{{ t('common.delete') }}</AppButton>
        </template>
      </template>
    </PageHeader>
    <AccountingTabs />

    <PageLoader v-if="!asset" />
    <div v-else class="space-y-6">
      <div class="grid gap-5 lg:grid-cols-3">
        <AppCard :title="t('assets.details')" class="lg:col-span-2">
          <dl class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-xs text-muted">{{ t('assets.state') }}</dt>
              <dd>
                <AppBadge :tone="statusTone">{{ statusText }}</AppBadge>
                <AppBadge v-if="repairText" :tone="asset.maintenance === 'approved' ? 'warning' : 'neutral'" class="ms-1">{{
                  repairText
                }}</AppBadge>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('assets.category') }}</dt>
              <dd>{{ asset.category ? local(asset.category.name_en, asset.category.name_ar) : '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ held ? t('assets.holder') : t('assets.warehouse') }}</dt>
              <dd class="font-medium">
                {{
                  asset.employee
                    ? local(asset.employee.name_en, asset.employee.name_ar)
                    : asset.warehouse
                      ? local(asset.warehouse.name_en, asset.warehouse.name_ar)
                      : '—'
                }}
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('assets.books_branch') }}</dt>
              <dd>{{ asset.branch ? local(asset.branch.name_en, asset.branch.name_ar) : '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('assets.serial_number') }}</dt>
              <dd>
                <bdi dir="ltr">{{ asset.serial_number || '—' }}</bdi>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('assets.location') }}</dt>
              <dd>{{ asset.location || '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('assets.account') }}</dt>
              <dd>{{ asset.account ? `${asset.account.code} · ${local(asset.account.name_en, asset.account.name_ar)}` : '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('assets.bought_on') }}</dt>
              <dd>
                <RouterLink
                  v-if="asset.receipt"
                  :to="{ name: 'inventory.operations.show', params: { id: asset.receipt.id } }"
                  class="text-primary hover:underline"
                >
                  <bdi dir="ltr">{{ asset.receipt.code }}</bdi>
                </RouterLink>
                <span v-if="asset.receipt">
                  · <bdi>{{ asset.receipt.supplier || '' }}</bdi> · <bdi>{{ format.date(asset.receipt.document_date) }}</bdi></span
                >
                <span v-else>{{ asset.reference || '—' }}</span>
              </dd>
            </div>
            <div v-if="asset.notes || asset.disposal_notes" class="sm:col-span-2">
              <dt class="text-xs text-muted">{{ t('accounting.transfers.notes') }}</dt>
              <dd class="whitespace-pre-line">{{ asset.disposal_notes || asset.notes }}</dd>
            </div>
          </dl>
        </AppCard>
        <AppCard :title="t('assets.value')">
          <dl class="space-y-3 text-sm">
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('assets.cost') }}</dt>
              <dd class="tabular-nums" dir="ltr">{{ amount(asset.cost) }}</dd>
            </div>
            <template v-if="asset.improvements.length">
              <div class="flex justify-between">
                <dt class="text-muted">{{ t('maintenance.added_by_repairs') }}</dt>
                <dd class="tabular-nums" dir="ltr">{{ amount(repairsAdded) }}</dd>
              </div>
              <div class="flex justify-between">
                <dt class="text-muted">{{ t('maintenance.total_cost') }}</dt>
                <dd class="tabular-nums" dir="ltr">{{ amount(asset.total_cost) }}</dd>
              </div>
            </template>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('assets.depreciated') }}</dt>
              <dd class="tabular-nums" dir="ltr">{{ amount(asset.depreciated) }}</dd>
            </div>
            <div class="flex justify-between border-t border-line pt-3 font-semibold">
              <dt>{{ t('assets.book_value') }}</dt>
              <dd class="tabular-nums" dir="ltr">{{ amount(asset.book_value) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('assets.in_service_on') }}</dt>
              <dd>{{ format.date(asset.in_service_on) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('assets.life') }}</dt>
              <dd class="text-end">
                {{ life(asset.life_months) }}
                <span v-if="asset.life_months > asset.useful_life_months" class="block text-xs text-muted">{{
                  t(
                    'maintenance.life_extended',
                    { n: asset.life_months - asset.useful_life_months },
                    asset.life_months - asset.useful_life_months,
                  )
                }}</span>
              </dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('assets.monthly') }}</dt>
              <dd class="tabular-nums" dir="ltr">{{ amount(asset.monthly) }}</dd>
            </div>
            <div v-if="Number(asset.sale_price) > 0" class="flex justify-between">
              <dt class="text-muted">{{ t('assets.sale_price') }}</dt>
              <dd class="tabular-nums" dir="ltr">{{ amount(asset.sale_price) }}</dd>
            </div>
          </dl>
        </AppCard>
      </div>

      <AppCard :title="t('assets.history')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('assets.history_what') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('assets.history_from') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('assets.history_to') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('assets.move.condition') }}</th>
              <th class="w-12" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in asset.movements" :key="m.id" class="border-b border-line">
              <td class="px-4 py-2.5">
                {{ format.date(m.moved_on) }}
                <span class="block font-mono text-xs text-muted">{{ m.code }}</span>
              </td>
              <td class="px-4 py-2.5">
                {{ t(`assets.move.kind.${m.kind}`) }}
                <span v-if="m.from_branch_id !== m.to_branch_id && m.to_branch" class="block text-xs text-warning">
                  {{ t('assets.history_branch', { branch: local(m.to_branch.name_en, m.to_branch.name_ar) }) }}
                </span>
              </td>
              <td class="px-4 py-2.5">{{ placeOf(m, 'from') }}</td>
              <td class="px-4 py-2.5">{{ placeOf(m, 'to') }}</td>
              <td class="px-4 py-2.5">
                {{ m.condition || '' }}
                <span v-if="m.notes" class="block text-xs text-muted">{{ noteOf(m.notes) }}</span>
              </td>
              <td class="px-2 py-2.5 text-end">
                <button
                  v-if="m.kind === 'assign'"
                  type="button"
                  class="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-ink"
                  :title="t('assets.handover.print')"
                  @click="print('print.asset-handover', { asset: asset.id, movement: m.id })"
                >
                  <Printer class="size-4" />
                </button>
              </td>
            </tr>
            <tr v-if="!asset.movements.length">
              <td colspan="6" class="px-4 py-8 text-center text-ink-soft">{{ t('assets.history_empty') }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>

      <AssetMaintenanceCard :asset="asset" @changed="load" />
      <AssetChargesCard v-if="asset.charges.length" :charges="asset.charges" @changed="load" />

      <AppCard :title="t('assets.depreciation_booked')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('assets.depreciation_entry') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('accounting.amount') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in asset.depreciation" :key="d.id" class="border-b border-line">
              <td class="px-4 py-2.5">{{ format.date(d.date) }}</td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ d.code }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(d.amount) }}</td>
            </tr>
            <tr v-if="!asset.depreciation.length">
              <td colspan="3" class="px-4 py-8 text-center text-ink-soft">{{ t('assets.depreciation_none') }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>

    <AssetFormDialog
      v-model:open="formOpen"
      :asset="asset"
      :categories="categories"
      :accounts="accounts"
      :cost-centers="costCenters"
      @saved="load"
    />
    <AssetDisposeDialog
      v-model:open="disposeOpen"
      :asset="asset"
      :lost="disposeLost"
      :chargeable="asset?.charges_allowed"
      @disposed="load"
    />
    <AssetMoveDialog v-model:open="moveOpen" :asset="asset" :mode="moveMode" @moved="load" />
  </div>
</template>
