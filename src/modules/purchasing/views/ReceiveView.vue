<script setup lang="ts">
import CurrencyPicker from '@/modules/accounting/currency/CurrencyPicker.vue'
import { fromBase, usePricesFollowCurrency } from '@/modules/accounting/currency'
import { Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { today, useBooks } from '@/modules/accounting/shared'
import { inventoryApi } from '@/modules/inventory/api'
import ProductPicker from '@/modules/inventory/components/ProductPicker.vue'
import LotFields from '@/modules/inventory/components/LotFields.vue'
import { lineKey, lotInput, splitLine } from '@/modules/inventory/lots'
import type { Warehouse } from '@/types/api'
import { purchasingApi, type OrderDetail, type OrderLine, type PurchaseOrder, type SupplierOption } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import SupplierSelect from '../components/SupplierSelect.vue'
import TotalsRows from '../components/TotalsRows.vue'
import { formErrors } from '../shared'

/**
 * Goods in from a supplier, against an approved order or without one. Posting it puts the goods in
 * stock and makes the supplier's bill (and its journal) at once.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { local, amount, inCurrency } = useBooks()

type LineProduct = OrderLine['product']
interface Line {
  key: string
  product: LineProduct
  orderLineId: string | null
  /** Still to come on the order, in the order's unit and in stock units. */
  remaining: string | null
  remainingStock: string | null
  quantity: string
  inPacks: boolean
  /** The order line counts packs: it may come in as packs or as pieces. */
  orderedInPacks: boolean
  unitCost: string
  lotNumber: string
  expiresOn: string
}

const warehouses = ref<Warehouse[]>([])
const openOrders = ref<PurchaseOrder[]>([])
const order = ref<OrderDetail | null>(null)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const header = reactive({
  supplier_id: null as string | null,
  purchase_order_id: '',
  warehouse_id: '',
  reference: '',
  document_date: today(),
  due_date: '',
  vat_rate: 15,
  notes: '',
  currency: 'SAR',
  exchange_rate: '1',
})
const lines = ref<Line[]>([])
// Prices typed before the supplier's currency was set keep their value (goods on an order keep the order's).
usePricesFollowCurrency(
  () => header.currency,
  () => lines.value,
  () => !order.value,
)
/** A product that tracks lots shows the lot and expiry column. */
const withLots = computed(() => lines.value.some((l) => l.product.tracks_lots))

const usable = computed(() => warehouses.value.filter((w) => w.can_use && w.is_active))
const packName = (p: LineProduct) => local(p.purchase_unit_en, p.purchase_unit_ar) || t('inventory.pack')
const lineAmount = (l: Line) => Number(l.quantity || 0) * Number(l.unitCost || 0)
const subtotal = computed(() => lines.value.reduce((s, l) => s + lineAmount(l), 0))
const supplier = ref<SupplierOption | null>(null)
/** A supplier who sells in another currency starts the receipt in it. */
function pickedSupplier(s: SupplierOption | null): void {
  supplier.value = s
  if (s?.currency && !order.value) header.currency = s.currency
}
const dueHint = computed(() =>
  supplier.value?.payment_days ? t('purchasing.receive.due_hint', { days: supplier.value.payment_days }) : '',
)

async function useOrder(id: string): Promise<void> {
  if (!id) {
    order.value = null
    lines.value = []
    return
  }
  const o = await purchasingApi.order(id)
  order.value = o
  header.supplier_id = o.supplier_id
  header.warehouse_id = o.warehouse_id
  header.vat_rate = Number(o.lines[0]?.vat_rate ?? 15)
  // Goods on an order come in at its currency and rate.
  header.currency = o.currency ?? 'SAR'
  header.exchange_rate = String(Number(o.exchange_rate ?? 1))
  lines.value = o.lines
    .filter((l) => Number(l.remaining) > 0)
    .map((l) => {
      // What is left of a pack line after a return is often not whole packs: it comes in as pieces.
      const factor = Number(l.product.purchase_factor) || 1
      const asPieces = l.in_purchase_units && !Number.isInteger(Number(l.remaining))
      return {
        key: lineKey(),
        product: l.product,
        orderLineId: l.id,
        remaining: l.remaining,
        remainingStock: l.remaining_stock,
        quantity: String(Number(asPieces ? l.remaining_stock : l.remaining)),
        inPacks: l.in_purchase_units && !asPieces,
        orderedInPacks: l.in_purchase_units,
        unitCost: asPieces ? perPiece(l.unit_cost, factor) : String(Number(l.unit_cost)),
        lotNumber: '',
        expiresOn: '',
      }
    })
}

async function loadOrders(): Promise<void> {
  openOrders.value = header.supplier_id
    ? ((await purchasingApi.orders({ supplier_id: header.supplier_id, status: 'approved,partial', per_page: 100 }).catch(() => null))
        ?.data ?? [])
    : []
}

onMounted(async () => {
  warehouses.value = await inventoryApi.warehouses().catch(() => [])
  header.warehouse_id = usable.value[0]?.id ?? ''
  const fromOrder = String(route.query.order ?? '')
  if (fromOrder) {
    header.purchase_order_id = fromOrder
    await useOrder(fromOrder)
  }
  await loadOrders()
})

watch(
  () => header.supplier_id,
  (now, before) => {
    if (before !== undefined && order.value && order.value.supplier_id !== now) {
      header.purchase_order_id = ''
      void useOrder('')
    }
    void loadOrders()
  },
)
watch(
  () => header.purchase_order_id,
  (id) => {
    if (id !== (order.value?.id ?? '')) void useOrder(id)
  },
)

/** A pack's price shared over its pieces. */
function perPiece(packCost: string | number, factor: number): string {
  return String(Number((Number(packCost) / factor).toFixed(4)))
}

/** Packs to pieces or back: the quantity and price follow, so the line's total stays the same. */
function unitSwitched(line: Line): void {
  const factor = Number(line.product.purchase_factor) || 1
  if (line.inPacks) {
    line.quantity = String(Number((Number(line.quantity) / factor).toFixed(3)))
    line.unitCost = String(Number((Number(line.unitCost) * factor).toFixed(4)))
  } else {
    line.quantity = String(Number((Number(line.quantity) * factor).toFixed(3)))
    line.unitCost = perPiece(line.unitCost, factor)
  }
}

function add(product: LineProduct & { average_cost?: string }): void {
  const packs = Number(product.purchase_factor) > 1
  const cost = Number(product.average_cost ?? 0) * (packs ? Number(product.purchase_factor) : 1)
  lines.value.push({
    key: lineKey(),
    product,
    orderLineId: null,
    remaining: null,
    remainingStock: null,
    orderedInPacks: false,
    quantity: '1',
    inPacks: packs,
    unitCost: fromBase(cost, header.currency, header.exchange_rate),
    lotNumber: '',
    expiresOn: '',
  })
}

async function submit(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const done = await purchasingApi.receive({
      supplier_id: header.supplier_id ?? '',
      warehouse_id: header.warehouse_id,
      purchase_order_id: order.value?.id ?? null,
      reference: header.reference || null,
      document_date: header.document_date,
      due_date: header.due_date || null,
      vat_rate: header.vat_rate,
      notes: header.notes || null,
      currency: order.value ? undefined : header.currency,
      exchange_rate: order.value || header.currency === 'SAR' ? undefined : header.exchange_rate,
      lines: lines.value
        .filter((l) => !order.value || Number(l.quantity) > 0)
        .map((l) =>
          order.value
            ? {
                purchase_order_line_id: l.orderLineId,
                quantity: String(l.quantity),
                in_purchase_units: l.inPacks,
                unit_cost: String(l.unitCost),
                ...lotInput(l.product.tracks_lots, l),
              }
            : {
                product_id: l.product.id,
                quantity: String(l.quantity),
                in_purchase_units: l.inPacks,
                unit_cost: String(l.unitCost),
                ...lotInput(l.product.tracks_lots, l),
              },
        ),
    })
    toast.success(t('purchasing.receive.done', { code: done.code, bill: done.bill?.code ?? '' }))
    await router.push({ name: 'inventory.operations.show', params: { id: done.id } })
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <PageHeader :title="t('purchasing.receive.title')" :subtitle="t('purchasing.receive.intro')">
      <template #actions>
        <AppButton :to="order ? { name: 'purchasing.order', params: { id: order.id } } : { name: 'purchasing.orders' }">
          {{ t('common.cancel') }}
        </AppButton>
        <AppButton type="submit" variant="primary" :loading="saving" :disabled="!lines.length">{{
          t('purchasing.receive.post')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <div class="space-y-6">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SupplierSelect v-model="header.supplier_id" :error="errors.supplier_id" @supplier="pickedSupplier" />
          <AppSelect
            v-model="header.purchase_order_id"
            :label="t('purchasing.receive.from_order')"
            :options="[
              { value: '', label: t('purchasing.receive.no_order') },
              ...openOrders.map((o) => ({ value: o.id, label: `${o.code} · ${inCurrency(o.total, o.currency)}` })),
            ]"
            :error="errors.purchase_order_id"
            :disabled="!header.supplier_id"
          />
          <AppSelect
            v-model="header.warehouse_id"
            :label="t('purchasing.warehouse')"
            :options="usable.map((w) => ({ value: w.id, label: local(w.name_en, w.name_ar) }))"
            :error="errors.warehouse_id"
            :disabled="!!order"
          />
          <AppInput v-model="header.reference" :label="t('purchasing.receive.invoice_no')" dir="ltr" :error="errors.reference" />
          <AppInput v-model="header.document_date" type="date" :label="t('purchasing.receive.date')" :error="errors.document_date" />
          <CurrencyPicker v-model:currency="header.currency" v-model:rate="header.exchange_rate" :errors="errors" :disabled="!!order" />
          <AppInput
            v-model="header.due_date"
            type="date"
            :label="t('purchasing.receive.due_date')"
            :hint="dueHint"
            :error="errors.due_date"
          />
          <AppSelect
            v-model="header.vat_rate"
            :label="t('purchasing.vat')"
            :options="[
              { value: 15, label: '15%' },
              { value: 0, label: '0%' },
            ]"
          />
        </div>
      </AppCard>

      <AppCard :title="t('inventory.products')" :padded="false">
        <p v-if="errors.lines" class="px-5 pt-4 text-sm text-danger">{{ errors.lines }}</p>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('inventory.product') }}</th>
                <th v-if="order" class="px-3 py-2.5 text-end font-semibold">{{ t('purchasing.orders.remaining') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('purchasing.receive.received_now') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('purchasing.unit_price') }}</th>
                <th v-if="withLots" class="px-3 py-2.5 text-start font-semibold">{{ t('lots.lot_and_expiry') }}</th>
                <th class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.line_total') }}</th>
                <th class="w-10" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(line, index) in lines" :key="line.key" class="border-b border-line align-top">
                <td class="px-5 py-3">
                  <span class="font-medium">{{ local(line.product.name_en, line.product.name_ar) }}</span>
                  <span class="block font-mono text-xs text-muted">{{ line.product.code }}</span>
                </td>
                <td v-if="order" class="px-3 py-3 text-end tabular-nums">
                  {{ Number(line.inPacks || !line.orderedInPacks ? line.remaining : line.remainingStock) }}
                </td>
                <td class="px-3 py-2">
                  <div class="flex items-center gap-2">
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
                      v-if="(!order || line.orderedInPacks) && Number(line.product.purchase_factor) > 1"
                      v-model="line.inPacks"
                      class="h-9 rounded-lg border border-line bg-surface px-2"
                      :aria-label="t('inventory.unit')"
                      @change="unitSwitched(line)"
                    >
                      <option :value="true">{{ packName(line.product) }}</option>
                      <option :value="false">{{ t(`inventory.units.${line.product.unit}`) }}</option>
                    </select>
                    <span v-else class="text-xs text-muted">{{
                      line.inPacks ? packName(line.product) : t(`inventory.units.${line.product.unit}`)
                    }}</span>
                  </div>
                  <span v-if="errors[`lines.${index}.quantity`]" class="mt-1 block text-xs text-danger">
                    {{ errors[`lines.${index}.quantity`] }}
                  </span>
                </td>
                <td class="px-3 py-2">
                  <input
                    v-model="line.unitCost"
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    class="h-9 w-28 rounded-lg border border-line px-2"
                    :aria-label="t('purchasing.unit_price')"
                    :class="{ 'border-danger': errors[`lines.${index}.unit_cost`] }"
                  />
                </td>
                <td v-if="withLots" class="px-3 py-2">
                  <LotFields
                    v-if="line.product.tracks_lots"
                    v-model:lot="line.lotNumber"
                    v-model:expiry="line.expiresOn"
                    :lot-error="errors[`lines.${index}.lot_number`]"
                    :expiry-error="errors[`lines.${index}.expires_on`]"
                    can-split
                    @split="splitLine(lines, index)"
                  />
                  <span v-else class="text-muted">—</span>
                </td>
                <td class="px-3 py-3 text-end font-medium tabular-nums">{{ amount(lineAmount(line)) }}</td>
                <td class="px-2 py-2">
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
                <td :colspan="withLots ? 7 : 6" class="px-5 py-6 text-center text-muted">
                  {{ order ? t('purchasing.receive.all_in') : t('purchasing.orders.no_lines') }}
                </td>
              </tr>
            </tbody>
            <TotalsRows
              v-if="lines.length"
              :span="(order ? 4 : 3) + (withLots ? 1 : 0)"
              :subtotal="subtotal"
              :rate="header.vat_rate"
              :total-label="t('purchasing.receive.bill_total')"
              :currency="header.currency"
              :exchange-rate="header.exchange_rate"
            />
          </table>
        </div>
        <div v-if="!order" class="p-4">
          <ProductPicker :exclude="lines.map((l) => l.product.id)" @pick="add" />
        </div>
      </AppCard>

      <AppCard>
        <AppTextarea v-model="header.notes" :label="t('purchasing.notes')" :error="errors.notes" />
        <p class="mt-3 text-xs text-muted">{{ t('purchasing.receive.books_note') }}</p>
      </AppCard>
    </div>
  </form>
</template>
