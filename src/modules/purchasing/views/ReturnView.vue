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
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { today, useBooks } from '@/modules/accounting/shared'
import { inventoryApi } from '@/modules/inventory/api'
import PayingBranchSelect from '@/modules/inventory/components/PayingBranchSelect.vue'
import ProductPicker from '@/modules/inventory/components/ProductPicker.vue'
import { lineKey } from '@/modules/inventory/lots'
import type { Product, Warehouse } from '@/types/api'
import { purchasingApi, type ReceiptOption } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import SupplierSelect from '../components/SupplierSelect.vue'
import TotalsRows from '../components/TotalsRows.vue'
import { formErrors } from '../shared'

/**
 * Goods sent back to a supplier. Stock goes down and a debit note lowers what is owed to them; when
 * the goods came on a receipt whose bill is unpaid, the debit note settles that bill straight away.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const { local, amount, inCurrency } = useBooks()

interface Line {
  key: string
  productId: string
  code: string
  name: string
  unit: string
  /** What can still go back from the receipt, in stock units. */
  returnable: string | null
  /** From a receipt, the lot of the receipt line: the goods go back out of it. */
  lotNumber: string | null
  expiresOn: string | null
  quantity: string
  unitCost: string
  /** An asset line: the units that can go back, and those chosen (the quantity follows them). */
  assets: { id: string; code: string; serial_number: string | null; depreciated: string }[] | null
  chosen: string[]
}

const warehouses = ref<Warehouse[]>([])
const receipts = ref<ReceiptOption[]>([])
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const header = reactive({
  supplier_id: null as string | null,
  return_of_id: '',
  warehouse_id: '',
  reference: '',
  document_date: today(),
  vat_rate: 15,
  notes: '',
  currency: 'SAR',
  exchange_rate: '1',
  /** From a company warehouse and no receipt: the branch whose goods go back. */
  owner_branch_id: '',
})
const lines = ref<Line[]>([])

const usable = computed(() => warehouses.value.filter((w) => w.can_use && w.is_active))
const receipt = computed(() => receipts.value.find((r) => r.id === header.return_of_id) ?? null)
// Prices typed before the supplier's currency was set keep their value (a receipt's lines keep the receipt's).
usePricesFollowCurrency(
  () => header.currency,
  () => lines.value,
  () => !receipt.value,
)
const lineAmount = (l: Line) => Number(l.quantity || 0) * Number(l.unitCost || 0)
const subtotal = computed(() => lines.value.reduce((s, l) => s + lineAmount(l), 0))

async function loadReceipts(): Promise<void> {
  receipts.value = header.supplier_id ? await purchasingApi.receipts({ supplier_id: header.supplier_id }).catch(() => []) : []
}

function fromReceipt(r: ReceiptOption | null): void {
  if (!r) {
    lines.value = []
    return
  }
  header.warehouse_id = r.warehouse_id
  header.vat_rate = Number(r.vat_rate ?? 15)
  // Every line shows, 0 where nothing can go back (returned already, or used since).
  lines.value = r.lines.map((l) => ({
    key: lineKey(),
    productId: l.product_id,
    code: l.code,
    name: local(l.name_en, l.name_ar),
    unit: l.unit,
    returnable: l.returnable,
    assets: l.assets,
    chosen: [],
    lotNumber: l.lot_number,
    expiresOn: l.expires_on,
    quantity: '',
    unitCost: Number(l.quantity) ? (Number(l.amount) / Number(l.quantity)).toFixed(4).replace(/\.?0+$/, '') : String(Number(l.unit_cost)),
  }))
}

onMounted(async () => {
  warehouses.value = await inventoryApi.warehouses().catch(() => [])
  header.warehouse_id = usable.value[0]?.id ?? ''
  if (route.query.supplier) header.supplier_id = String(route.query.supplier)
})

watch(
  () => header.supplier_id,
  async () => {
    header.return_of_id = ''
    lines.value = []
    await loadReceipts()
    if (route.query.receipt && receipts.value.some((r) => r.id === route.query.receipt)) header.return_of_id = String(route.query.receipt)
  },
)
watch(
  () => header.return_of_id,
  () => {
    // Messages about the lines of the receipt left behind no longer apply.
    errors.value = {}
    fromReceipt(receipt.value)
    // Goods go back at the currency and rate they came in at.
    if (receipt.value) {
      header.currency = receipt.value.currency ?? 'SAR'
      header.exchange_rate = String(Number(receipt.value.exchange_rate ?? 1))
    }
  },
)

function add(product: Product): void {
  lines.value.push({
    key: lineKey(),
    productId: product.id,
    code: product.code,
    name: local(product.name_en, product.name_ar),
    unit: product.unit,
    returnable: null,
    assets: null,
    chosen: [],
    lotNumber: null,
    expiresOn: null,
    quantity: '1',
    unitCost: fromBase(product.average_cost, header.currency, header.exchange_rate),
  })
}

async function submit(): Promise<void> {
  saving.value = true
  errors.value = {}
  // Only lines with a quantity go back.
  const sent = lines.value.map((line, index) => ({ line, index })).filter(({ line }) => Number(line.quantity) > 0)
  try {
    const done = await purchasingApi.returnGoods({
      supplier_id: header.supplier_id ?? '',
      warehouse_id: header.warehouse_id,
      return_of_id: header.return_of_id || null,
      reference: header.reference || null,
      document_date: header.document_date,
      vat_rate: header.vat_rate,
      notes: header.notes,
      owner_branch_id: receipt.value ? null : header.owner_branch_id || null,
      currency: receipt.value ? undefined : header.currency,
      exchange_rate: receipt.value || header.currency === 'SAR' ? undefined : header.exchange_rate,
      lines: sent.map(({ line: l }) => ({
        product_id: l.productId,
        lot_number: l.lotNumber,
        quantity: String(l.quantity),
        in_purchase_units: false,
        unit_cost: String(l.unitCost),
        ...(l.assets ? { asset_ids: l.chosen } : {}),
      })),
    })
    toast.success(t('purchasing.return.done', { code: done.code, note: done.bill?.code ?? '' }))
    await router.push({ name: 'inventory.operations.show', params: { id: done.id } })
  } catch (error) {
    errors.value = formErrors(
      error,
      t('common.something_wrong'),
      toast.error,
      sent.map(({ index }) => index),
    )
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <PageHeader :title="t('purchasing.return.title')" :subtitle="t('purchasing.return.intro')">
      <template #actions>
        <AppButton type="submit" variant="primary" :loading="saving" :disabled="!lines.some((l) => Number(l.quantity) > 0)">
          {{ t('purchasing.return.post') }}
        </AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <div class="space-y-6">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SupplierSelect
            v-model="header.supplier_id"
            :error="errors.supplier_id"
            @supplier="(s) => s?.currency && !receipt && (header.currency = s.currency)"
          />
          <AppSelect
            v-model="header.return_of_id"
            :label="t('purchasing.return.of_receipt')"
            :options="[
              { value: '', label: t('purchasing.return.no_receipt') },
              ...receipts.map((r) => ({
                value: r.id,
                label: `${r.code} · ${format.date(r.document_date)}${r.reference ? ' · ' + r.reference : ''} · ${inCurrency(r.total, r.currency)}`,
              })),
            ]"
            :error="errors.return_of_id"
            :disabled="!header.supplier_id"
          />
          <AppSelect
            v-model="header.warehouse_id"
            :label="t('purchasing.return.from_warehouse')"
            :options="usable.map((w) => ({ value: w.id, label: local(w.name_en, w.name_ar) }))"
            :error="errors.warehouse_id"
          />
          <PayingBranchSelect
            v-if="!receipt"
            v-model="header.owner_branch_id"
            :warehouse="warehouses.find((w) => w.id === header.warehouse_id)"
            :hint="t('inventory.paying_branch_return_hint')"
            :error="errors.owner_branch_id"
          />
          <AppInput v-model="header.document_date" type="date" :label="t('purchasing.return.date')" :error="errors.document_date" />
          <CurrencyPicker v-model:currency="header.currency" v-model:rate="header.exchange_rate" :errors="errors" :disabled="!!receipt" />
          <AppInput v-model="header.reference" :label="t('purchasing.return.reference')" dir="ltr" :error="errors.reference" />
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
                <th v-if="receipt" class="px-3 py-2.5 text-end font-semibold">{{ t('purchasing.return.can_return') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('purchasing.return.quantity') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('purchasing.unit_price') }}</th>
                <th class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.line_total') }}</th>
                <th class="w-10" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(line, index) in lines" :key="line.key" class="border-b border-line align-top">
                <td class="px-5 py-3">
                  <span class="font-medium">{{ line.name }}</span>
                  <span class="block font-mono text-xs text-muted">{{ line.code }}</span>
                  <span v-if="line.lotNumber" class="mt-0.5 block text-xs text-muted">
                    {{ t('lots.lot') }} <span class="font-mono" dir="ltr">{{ line.lotNumber }}</span>
                    <template v-if="line.expiresOn"> · {{ t('lots.expires') }} {{ format.date(line.expiresOn) }}</template>
                  </span>
                </td>
                <td v-if="receipt" class="px-3 py-3 text-end tabular-nums">{{ Number(line.returnable) }}</td>
                <td class="px-3 py-2">
                  <div class="flex items-center gap-2">
                    <input
                      v-model="line.quantity"
                      type="number"
                      min="0"
                      step="0.001"
                      :readonly="!!line.assets"
                      :max="line.returnable ?? undefined"
                      :disabled="line.returnable !== null && Number(line.returnable) <= 0"
                      dir="ltr"
                      class="h-9 w-24 rounded-lg border border-line px-2"
                      :aria-label="t('purchasing.return.quantity')"
                      :class="{ 'border-danger': errors[`lines.${index}.quantity`] }"
                    />
                    <span class="text-xs text-muted">{{ t(`inventory.units.${line.unit}`) }}</span>
                  </div>
                  <span v-if="errors[`lines.${index}.quantity`]" class="mt-1 block text-xs text-danger">
                    {{ errors[`lines.${index}.quantity`] }}
                  </span>
                  <fieldset v-if="line.assets?.length" class="mt-2 space-y-1">
                    <legend class="text-xs text-muted">{{ t('purchasing.return.choose_units') }}</legend>
                    <label v-for="unit in line.assets" :key="unit.id" class="flex items-center gap-2 text-xs">
                      <input
                        v-model="line.chosen"
                        type="checkbox"
                        :value="unit.id"
                        class="accent-(--color-primary)"
                        @change="line.quantity = String(line.chosen.length || '')"
                      />
                      <span class="font-mono" dir="ltr">{{ unit.code }}</span>
                      <span v-if="unit.serial_number" class="text-muted" dir="ltr">{{ unit.serial_number }}</span>
                      <span v-if="Number(unit.depreciated)" class="text-muted">{{
                        t('purchasing.return.depreciated', { amount: amount(unit.depreciated) })
                      }}</span>
                    </label>
                  </fieldset>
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
                  />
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
                <td colspan="6" class="px-5 py-6 text-center text-muted">{{ t('purchasing.orders.no_lines') }}</td>
              </tr>
              <tr v-else-if="receipt && lines.every((l) => Number(l.returnable) <= 0)">
                <td colspan="6" class="px-5 py-3 text-center text-muted">{{ t('purchasing.return.all_back') }}</td>
              </tr>
            </tbody>
            <TotalsRows
              v-if="lines.length"
              :span="receipt ? 4 : 3"
              :subtotal="subtotal"
              :rate="header.vat_rate"
              :total-label="t('purchasing.return.note_total')"
              :currency="header.currency"
              :exchange-rate="header.exchange_rate"
            />
          </table>
        </div>
        <div v-if="!receipt" class="p-4">
          <ProductPicker :exclude="lines.map((l) => l.productId)" @pick="add" />
        </div>
      </AppCard>

      <AppCard>
        <AppTextarea v-model="header.notes" :label="t('purchasing.return.reason')" :error="errors.notes" required />
        <p class="mt-3 text-xs text-muted">{{ t('purchasing.return.books_note') }}</p>
      </AppCard>
    </div>
  </form>
</template>
