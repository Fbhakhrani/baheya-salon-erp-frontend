<script setup lang="ts">
import { halalas, percentOf, sar, times } from '@/app/money'
import { CheckCircle2, PackageCheck, Trash2, XCircle } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import CurrencyPicker from '@/modules/accounting/currency/CurrencyPicker.vue'
import { fromBase, usePricesFollowCurrency } from '@/modules/accounting/currency'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { today, useBooks } from '@/modules/accounting/shared'
import { inventoryApi } from '@/modules/inventory/api'
import ProductPicker from '@/modules/inventory/components/ProductPicker.vue'
import type { Warehouse } from '@/types/api'
import { purchasingApi, type OrderDetail, type OrderLine, type SupplierOption } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import SupplierSelect from '../components/SupplierSelect.vue'
import TotalsRows from '../components/TotalsRows.vue'
import { formErrors, orderTone, type UnitLine, unitSwitched } from '../shared'

/** A purchase order: drafted and changed until approved, then received against. */
const props = defineProps<{ id?: string }>()

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount } = useBooks()

type LineProduct = OrderLine['product']
interface Line {
  product: LineProduct
  quantity: string
  inPacks: boolean
  unitSwitch?: UnitLine['unitSwitch']
  unitCost: string
  vatRate: number
}

const order = ref<OrderDetail | null>(null)
const warehouses = ref<Warehouse[]>([])
const loading = ref(!!props.id)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const header = reactive({
  supplier_id: null as string | null,
  warehouse_id: '',
  order_date: today(),
  expected_on: '',
  notes: '',
  currency: 'SAR',
  exchange_rate: '1',
})
const lines = ref<Line[]>([])
// Prices typed before the supplier's currency was set keep their value (a saved order keeps its own).
usePricesFollowCurrency(
  () => header.currency,
  () => lines.value,
  () => !props.id,
)

const editable = computed(() => !order.value || order.value.status === 'draft')
/** A new order starts in the supplier's usual currency. */
function usualCurrency(s: SupplierOption | null): void {
  if (s?.currency && !props.id && canEdit.value) header.currency = s.currency
}
const canEdit = computed(() => editable.value && session.can('purchasing.order'))
const usable = computed(() => warehouses.value.filter((w) => w.can_use && w.is_active))
const packName = (p: LineProduct) => local(p.purchase_unit_en, p.purchase_unit_ar) || t('inventory.pack')
/** Worked in halalas so the totals match the server's; shown in SAR. */
const lineHalalas = (l: Line) => times(halalas(l.unitCost), l.quantity || 0)
const lineAmount = (l: Line) => sar(lineHalalas(l))
const subtotal = computed(() => sar(lines.value.reduce((s, l) => s + lineHalalas(l), 0)))
const vat = computed(() => sar(lines.value.reduce((s, l) => s + percentOf(lineHalalas(l), l.vatRate), 0)))

/**
 * A quantity on a pack line, as packs when whole and as pieces when not: after a return, 0.417 of
 * a box of 12 reads "5 pcs". `stock` is the pieces when the server gives them.
 */
function inUnits(line: Line, packs: string | undefined, stock?: string): string {
  const value = Number(packs ?? 0)
  if (!value) return ''
  if (!line.inPacks || Number.isInteger(value)) return String(value)
  const factor = Number(line.product.purchase_factor) || 1
  const pieces = stock !== undefined ? Number(stock) : Math.round(value * factor)
  return `${pieces} ${t(`inventory.units.${line.product.unit}`)}`
}

function fill(o: OrderDetail): void {
  order.value = o
  Object.assign(header, {
    supplier_id: o.supplier_id,
    warehouse_id: o.warehouse_id,
    order_date: o.order_date,
    expected_on: o.expected_on ?? '',
    notes: o.notes ?? '',
    currency: o.currency ?? 'SAR',
    exchange_rate: String(Number(o.exchange_rate ?? 1)),
  })
  lines.value = o.lines.map((l) => ({
    product: l.product,
    quantity: String(Number(l.quantity)),
    inPacks: l.in_purchase_units,
    unitCost: String(Number(l.unit_cost)),
    vatRate: Number(l.vat_rate),
  }))
}

onMounted(async () => {
  warehouses.value = await inventoryApi.warehouses().catch(() => [])
  if (props.id) {
    try {
      fill(await purchasingApi.order(props.id))
    } finally {
      loading.value = false
    }
  } else {
    header.warehouse_id = usable.value[0]?.id ?? ''
  }
})

function add(product: LineProduct & { average_cost?: string }): void {
  const packs = Number(product.purchase_factor) > 1
  const cost = Number(product.average_cost ?? 0) * (packs ? Number(product.purchase_factor) : 1)
  lines.value.push({ product, quantity: '1', inPacks: packs, unitCost: fromBase(cost, header.currency, header.exchange_rate), vatRate: 15 })
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const body = {
    supplier_id: header.supplier_id ?? '',
    warehouse_id: header.warehouse_id,
    order_date: header.order_date,
    expected_on: header.expected_on || null,
    notes: header.notes || null,
    currency: header.currency,
    exchange_rate: header.currency === 'SAR' ? null : header.exchange_rate,
    lines: lines.value.map((l) => ({
      product_id: l.product.id,
      quantity: String(l.quantity),
      in_purchase_units: l.inPacks,
      unit_cost: String(l.unitCost),
      vat_rate: l.vatRate,
    })),
  }
  try {
    const saved = order.value ? await purchasingApi.updateOrder(order.value.id, body) : await purchasingApi.createOrder(body)
    toast.success(t('purchasing.orders.saved', { code: saved.code }))
    if (!order.value) await router.replace({ name: 'purchasing.order', params: { id: saved.id } })
    else fill(saved)
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

async function act(action: 'approve' | 'close'): Promise<void> {
  if (!order.value) return
  if (action === 'close' && !(await ask.confirm(t('purchasing.orders.close_confirm')))) return
  saving.value = true
  try {
    fill(action === 'approve' ? await purchasingApi.approveOrder(order.value.id) : await purchasingApi.closeOrder(order.value.id))
    toast.success(t(`purchasing.orders.${action}d`))
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageLoader v-if="loading" />
  <form v-else novalidate @submit.prevent="save">
    <PageHeader
      :title="order ? order.code : t('purchasing.orders.new')"
      :subtitle="order ? local(order.supplier.name_en, order.supplier.name_ar) : ''"
    >
      <template #actions>
        <AppBadge v-if="order" :tone="orderTone[order.status]">{{ t(`purchasing.orders.status.${order.status}`) }}</AppBadge>
        <AppButton
          v-if="order && ['approved', 'partial'].includes(order.status) && session.can('purchasing.order')"
          variant="primary"
          :icon="PackageCheck"
          :to="{ name: 'purchasing.receive', query: { order: order.id } }"
        >
          {{ t('purchasing.orders.receive') }}
        </AppButton>
        <AppButton
          v-if="order?.status === 'draft' && session.can('purchasing.approve')"
          :icon="CheckCircle2"
          :loading="saving"
          @click="act('approve')"
        >
          {{ t('purchasing.orders.approve') }}
        </AppButton>
        <AppButton
          v-if="order && ['draft', 'approved', 'partial'].includes(order.status) && session.can('purchasing.order')"
          variant="ghost"
          :icon="XCircle"
          :loading="saving"
          @click="act('close')"
        >
          {{ order.status === 'partial' ? t('purchasing.orders.close') : t('purchasing.orders.cancel') }}
        </AppButton>
        <AppButton v-if="canEdit" type="submit" variant="primary" :loading="saving" :disabled="!lines.length">
          {{ t('common.save') }}
        </AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <div class="space-y-6">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SupplierSelect v-model="header.supplier_id" :error="errors.supplier_id" :disabled="!canEdit" @supplier="usualCurrency" />
          <AppSelect
            v-model="header.warehouse_id"
            :label="t('purchasing.deliver_to')"
            :options="(canEdit ? usable : warehouses).map((w) => ({ value: w.id, label: local(w.name_en, w.name_ar) }))"
            :error="errors.warehouse_id"
            :disabled="!canEdit"
            required
          />
          <AppInput
            v-model="header.order_date"
            type="date"
            :label="t('purchasing.orders.order_date')"
            :error="errors.order_date"
            :disabled="!canEdit"
          />
          <AppInput
            v-model="header.expected_on"
            type="date"
            :label="t('purchasing.orders.expected_on')"
            :error="errors.expected_on"
            :disabled="!canEdit"
          />
          <CurrencyPicker v-model:currency="header.currency" v-model:rate="header.exchange_rate" :errors="errors" :disabled="!canEdit" />
        </div>
      </AppCard>

      <AppCard :title="t('inventory.products')" :padded="false">
        <p v-if="errors.lines" class="px-5 pt-4 text-sm text-danger">{{ errors.lines }}</p>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('inventory.product') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('inventory.quantity') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('purchasing.unit_price') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('purchasing.vat') }}</th>
                <th class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.line_total') }}</th>
                <template v-if="order && !editable">
                  <th class="px-3 py-2.5 text-end font-semibold">{{ t('purchasing.orders.received') }}</th>
                  <th class="px-3 py-2.5 text-end font-semibold">{{ t('purchasing.orders.returned') }}</th>
                  <th class="px-3 py-2.5 text-end font-semibold">{{ t('purchasing.orders.remaining') }}</th>
                </template>
                <th v-if="canEdit" class="w-10" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(line, index) in lines" :key="line.product.id" class="border-b border-line align-top">
                <td class="px-5 py-3">
                  <span class="font-medium">{{ local(line.product.name_en, line.product.name_ar) }}</span>
                  <span class="block font-mono text-xs text-muted">{{ line.product.code }}</span>
                </td>
                <td class="px-3 py-2">
                  <div v-if="canEdit" class="flex items-center gap-2">
                    <input
                      v-model="line.quantity"
                      type="number"
                      min="0"
                      step="0.001"
                      dir="ltr"
                      class="h-9 w-24 rounded-lg border border-line px-2"
                      :aria-label="t('inventory.quantity')"
                      :class="{ 'border-danger': errors[`lines.${index}.quantity`] }"
                    />
                    <select
                      v-if="Number(line.product.purchase_factor) > 1"
                      v-model="line.inPacks"
                      class="h-9 rounded-lg border border-line bg-surface px-2"
                      :aria-label="t('inventory.unit')"
                      @change="unitSwitched(line)"
                    >
                      <option :value="true">{{ packName(line.product) }}</option>
                      <option :value="false">{{ t(`inventory.units.${line.product.unit}`) }}</option>
                    </select>
                    <span v-else class="text-xs text-muted">{{ t(`inventory.units.${line.product.unit}`) }}</span>
                  </div>
                  <span v-else dir="ltr">
                    {{ Number(line.quantity) }} {{ line.inPacks ? packName(line.product) : t(`inventory.units.${line.product.unit}`) }}
                  </span>
                </td>
                <td class="px-3 py-2">
                  <input
                    v-if="canEdit"
                    v-model="line.unitCost"
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    class="h-9 w-28 rounded-lg border border-line px-2"
                    :aria-label="t('purchasing.unit_price')"
                    :class="{ 'border-danger': errors[`lines.${index}.unit_cost`] }"
                  />
                  <span v-else class="tabular-nums">{{ amount(line.unitCost) }}</span>
                </td>
                <td class="px-3 py-2">
                  <select
                    v-if="canEdit"
                    v-model="line.vatRate"
                    class="h-9 rounded-lg border border-line bg-surface px-2"
                    :aria-label="t('purchasing.vat')"
                  >
                    <option :value="15">15%</option>
                    <option :value="0">0%</option>
                  </select>
                  <span v-else>{{ line.vatRate }}%</span>
                </td>
                <td class="px-3 py-3 text-end font-medium tabular-nums">{{ amount(lineAmount(line)) }}</td>
                <template v-if="order && !editable">
                  <td class="px-3 py-3 text-end tabular-nums">{{ inUnits(line, order.lines[index]?.received) || '0' }}</td>
                  <td class="px-3 py-3 text-end tabular-nums">{{ inUnits(line, order.lines[index]?.returned) || '—' }}</td>
                  <td class="px-3 py-3 text-end font-medium tabular-nums">
                    {{ inUnits(line, order.lines[index]?.remaining, order.lines[index]?.remaining_stock) || '—' }}
                  </td>
                </template>
                <td v-if="canEdit" class="px-2 py-2">
                  <button
                    type="button"
                    class="grid size-8 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
                    :aria-label="t('common.delete')"
                    @click="lines.splice(index, 1)"
                  >
                    <Trash2 class="size-4" />
                  </button>
                </td>
              </tr>
              <tr v-if="!lines.length">
                <td colspan="9" class="px-5 py-6 text-center text-muted">{{ t('purchasing.orders.no_lines') }}</td>
              </tr>
            </tbody>
            <TotalsRows
              v-if="lines.length"
              :span="4"
              :subtotal="subtotal"
              :vat="vat"
              :total-label="t('purchasing.total')"
              :currency="header.currency"
              :exchange-rate="header.exchange_rate"
            />
          </table>
        </div>
        <div v-if="canEdit" class="p-4">
          <ProductPicker :exclude="lines.map((l) => l.product.id)" @pick="add" />
        </div>
      </AppCard>

      <AppCard v-if="order?.receipts.length" :title="t('purchasing.orders.receipts')">
        <ul class="divide-y divide-line text-sm">
          <li v-for="r in order.receipts" :key="r.id" class="flex items-center justify-between py-2">
            <RouterLink :to="{ name: 'inventory.operations.show', params: { id: r.id } }" class="font-mono text-primary hover:underline">
              {{ r.code }}
            </RouterLink>
            <span class="text-muted">{{ format.date(r.document_date) }}</span>
          </li>
        </ul>
      </AppCard>

      <AppCard>
        <AppTextarea v-model="header.notes" :label="t('purchasing.notes')" :error="errors.notes" :disabled="!canEdit" />
        <p v-if="order" class="mt-3 text-xs text-muted">
          {{ t('purchasing.created_by', { name: order.creator?.name ?? '—' }) }}
          <template v-if="order.approver"> · {{ t('purchasing.approved_by', { name: order.approver.name }) }}</template>
        </p>
      </AppCard>
    </div>
  </form>
</template>
