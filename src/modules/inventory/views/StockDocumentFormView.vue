<script setup lang="ts">
import { today } from '@/modules/accounting/shared'
import { Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { inventoryApi } from '@/modules/inventory/api'
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import PayingBranchSelect from '@/modules/inventory/components/PayingBranchSelect.vue'
import ProductPicker from '@/modules/inventory/components/ProductPicker.vue'
import LotFields from '@/modules/inventory/components/LotFields.vue'
import { lineKey, lotInput, splitLine } from '@/modules/inventory/lots'
import { quantity } from '@/modules/inventory/format'
import LotExpiry from '@/modules/inventory/components/LotExpiry.vue'
import type { LotStatus, Product, StockDocumentType, Warehouse } from '@/types/api'

/**
 * New receipt, stock count or transfer. Validating posts it to stock straight away.
 */
const props = defineProps<{ type: StockDocumentType }>()

const { t, locale } = useI18n()
const router = useRouter()
const toast = useToast()
const format = useFormat()

const warehouses = ref<Warehouse[]>([])
const saving = ref(false)
const errors = ref<Record<string, string>>({})

const header = reactive({
  warehouse_id: '',
  to_warehouse_id: '',
  supplier: '',
  reference: '',
  document_date: today(),
  notes: '',
  owner_branch_id: '',
})

interface Line {
  key: string
  product: Product
  quantity: string
  inPacks: boolean
  unitCost: string
  /** On hand in the chosen warehouse, for counts and transfers. */
  available: string | null
  lotNumber: string
  expiresOn: string
  /** On a count of a product that tracks lots: a lot the warehouse holds (fixed), or the stock in no lot. */
  heldLot?: { number: string | null; expiresOn: string | null; status?: LotStatus; daysLeft?: number }
}
const lines = ref<Line[]>([])

const usable = computed(() => warehouses.value.filter((w) => w.can_use && w.is_active))
const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''

onMounted(async () => {
  warehouses.value = await inventoryApi.warehouses()
  header.warehouse_id = usable.value[0]?.id ?? ''
})

async function availableAt(product: Product): Promise<string> {
  const detail = await inventoryApi.product(product.id)
  return detail.stock?.find((s) => s.warehouse.id === header.warehouse_id)?.quantity ?? '0'
}

function newLine(product: Product): Line {
  return {
    key: lineKey(),
    product,
    quantity: props.type === 'adjustment' ? '' : '1',
    inPacks: props.type === 'receipt' && Number(product.purchase_factor) > 1,
    unitCost: '',
    available: null,
    lotNumber: '',
    expiresOn: '',
  }
}

/**
 * A count of a product that tracks lots has a line for each lot the warehouse holds, and one for
 * its stock in no lot if any; goods found in another lot get a line of their own.
 */
async function countLines(product: Product): Promise<Line[]> {
  const held = await inventoryApi.lots(product.id)
  const here = (rows: { id: string; quantity: string }[]) => rows.find((w) => w.id === header.warehouse_id)?.quantity
  const counted: Line[] = held.lots.flatMap((lot) => {
    const quantity = here(lot.warehouses)
    if (quantity === undefined) return []
    return [
      {
        ...newLine(product),
        available: quantity,
        heldLot: { number: lot.number, expiresOn: lot.expires_on, status: lot.status, daysLeft: lot.days_left },
      },
    ]
  })
  const noLot = here(held.no_lot)
  if (noLot !== undefined && Number(noLot) !== 0)
    counted.push({ ...newLine(product), available: noLot, heldLot: { number: null, expiresOn: null } })
  return counted.length ? counted : [{ ...newLine(product), available: '0' }]
}

async function add(product: Product): Promise<void> {
  if (props.type === 'adjustment' && product.tracks_lots) {
    lines.value.push(...(await countLines(product)))
    return
  }
  const line = newLine(product)
  lines.value.push(line)
  if (props.type !== 'receipt') line.available = await availableAt(product)
}

/** Goods found in a lot the count doesn't list yet: a line, after the product's others, to type its number and expiry. */
function anotherLot(index: number): void {
  const line = lines.value[index]
  if (!line) return
  let last = index
  while (lines.value[last + 1]?.product.id === line.product.id) last += 1
  lines.value.splice(last + 1, 0, { ...newLine(line.product), available: '0' })
}

// Moving to another warehouse changes what is on hand, and the lots a count lists.
watch(
  () => header.warehouse_id,
  async () => {
    if (props.type === 'receipt') return
    const products = [...new Map(lines.value.map((l) => [l.product.id, l.product])).values()]
    const next: Line[] = []
    for (const product of products) {
      if (props.type === 'adjustment' && product.tracks_lots) next.push(...(await countLines(product)))
      else next.push(...lines.value.filter((l) => l.product.id === product.id).map((l) => ({ ...l, available: null })))
    }
    lines.value = next
    for (const line of lines.value) if (line.available === null) line.available = await availableAt(line.product)
  },
)

const stockQuantity = (line: Line) => Number(line.quantity || 0) * (line.inPacks ? Number(line.product.purchase_factor) : 1)
const lineTotal = (line: Line) => Number(line.quantity || 0) * Number(line.unitCost || 0)
const total = computed(() => lines.value.reduce((sum, line) => sum + lineTotal(line), 0))
/** A receipt or count with a product that tracks lots shows the lot and expiry column. */
const withLots = computed(() => props.type !== 'transfer' && lines.value.some((l) => l.product.tracks_lots))
const packName = (p: Product) => local(p.purchase_unit_en, p.purchase_unit_ar) || t('inventory.pack')

/** What a count line says of its lot: a held lot by number, a new one with its expiry, or none. */
function countedLot(line: Line) {
  if (!line.product.tracks_lots) return {}
  if (line.heldLot) return { lot_number: line.heldLot.number, expires_on: null }
  return lotInput(true, line)
}

async function submit(): Promise<void> {
  errors.value = {}
  // A count line left blank was not counted: it stays as it is.
  const sent = lines.value
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => props.type !== 'adjustment' || String(line.quantity).trim() !== '')
  if (!sent.length) {
    toast.error(t('inventory.count_nothing'))
    return
  }
  saving.value = true
  try {
    const document = await inventoryApi.postDocument({
      type: props.type,
      warehouse_id: header.warehouse_id,
      to_warehouse_id: props.type === 'transfer' ? header.to_warehouse_id : undefined,
      supplier: props.type === 'receipt' ? header.supplier || null : undefined,
      reference: header.reference || null,
      document_date: header.document_date,
      notes: header.notes || null,
      owner_branch_id: props.type === 'transfer' ? undefined : header.owner_branch_id || null,
      lines: sent.map(({ line }) => ({
        product_id: line.product.id,
        quantity: String(line.quantity),
        in_purchase_units: line.inPacks,
        unit_cost: props.type === 'receipt' ? String(line.unitCost) : undefined,
        ...(props.type === 'receipt' ? lotInput(line.product.tracks_lots, line) : {}),
        ...(props.type === 'adjustment' ? countedLot(line) : {}),
      })),
    })
    toast.success(t('inventory.posted', { code: document.code }))
    await router.push({ name: 'inventory.operations.show', params: { id: document.id } })
  } catch (error) {
    // Messages name the lines sent; put each on its row on the page.
    const invalid = validationErrors(error)
    const onPage = (key: string) => key.replace(/^lines\.(\d+)\./, (_, n: string) => `lines.${sent[Number(n)]?.index ?? n}.`)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [onPage(key), value[0] ?? '']))
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <PageHeader :title="t(`inventory.new_${type}`)" :subtitle="t(`inventory.${type}_intro`)">
      <template #actions>
        <AppButton :to="{ name: 'inventory.operations' }">{{ t('common.cancel') }}</AppButton>
        <AppButton type="submit" variant="primary" :loading="saving" :disabled="!lines.length">{{ t('inventory.validate') }}</AppButton>
      </template>
    </PageHeader>
    <InventoryTabs />

    <div class="space-y-6">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AppSelect
            v-model="header.warehouse_id"
            :label="type === 'transfer' ? t('inventory.from') : t('inventory.warehouse')"
            :options="usable.map((w) => ({ value: w.id, label: local(w.name_en, w.name_ar) }))"
            :error="errors.warehouse_id"
          />
          <AppSelect
            v-if="type === 'transfer'"
            v-model="header.to_warehouse_id"
            :label="t('inventory.to')"
            :placeholder="t('inventory.choose')"
            :options="
              warehouses
                .filter((w) => w.id !== header.warehouse_id && w.is_active)
                .map((w) => ({ value: w.id, label: local(w.name_en, w.name_ar) }))
            "
            :error="errors.to_warehouse_id"
          />
          <PayingBranchSelect
            v-if="type !== 'transfer'"
            v-model="header.owner_branch_id"
            :warehouse="warehouses.find((w) => w.id === header.warehouse_id)"
            :hint="type === 'adjustment' ? t('inventory.paying_branch_count_hint') : undefined"
            :error="errors.owner_branch_id"
          />
          <AppInput v-if="type === 'receipt'" v-model="header.supplier" :label="t('inventory.supplier')" :error="errors.supplier" />
          <AppInput v-model="header.reference" :label="t('inventory.supplier_reference')" dir="ltr" :error="errors.reference" />
          <AppInput v-model="header.document_date" type="date" :label="t('inventory.date')" :error="errors.document_date" />
        </div>
      </AppCard>

      <AppCard :title="t('inventory.products')" :padded="false">
        <p v-if="errors.lines" class="px-5 pt-4 text-sm text-danger">{{ errors.lines }}</p>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('inventory.product') }}</th>
                <th v-if="type !== 'receipt'" class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.on_hand') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">
                  {{ type === 'adjustment' ? t('inventory.counted') : t('inventory.quantity') }}
                </th>
                <th v-if="type === 'receipt'" class="px-3 py-2.5 text-start font-semibold">{{ t('inventory.cost_per', { unit: '' }) }}</th>
                <th v-if="withLots" class="px-3 py-2.5 text-start font-semibold">{{ t('lots.lot_and_expiry') }}</th>
                <th class="px-3 py-2.5 text-end font-semibold">
                  {{ type === 'adjustment' ? t('inventory.difference') : t('inventory.in_stock_units') }}
                </th>
                <th v-if="type === 'receipt'" class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.line_total') }}</th>
                <th class="w-10" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="(line, index) in lines" :key="line.key" class="border-b border-line align-top">
                <td class="px-5 py-3">
                  <template v-if="lines[index - 1]?.product.id !== line.product.id">
                    <span class="font-medium" dir="auto">{{ local(line.product.name_en, line.product.name_ar) }}</span>
                    <span class="block font-mono text-xs text-muted">{{ line.product.code }}</span>
                  </template>
                  <span v-if="errors[`lines.${index}.product_id`]" class="block text-xs text-danger">{{
                    errors[`lines.${index}.product_id`]
                  }}</span>
                </td>
                <td v-if="type !== 'receipt'" class="px-3 py-3 text-end text-muted" dir="ltr">
                  {{ line.available === null ? '…' : quantity(line.available, line.product.unit, t) }}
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
                      v-if="Number(line.product.purchase_factor) > 1 && type !== 'adjustment'"
                      v-model="line.inPacks"
                      class="h-9 rounded-lg border border-line bg-surface px-2"
                      :aria-label="t('inventory.unit')"
                    >
                      <option :value="true">{{ packName(line.product) }}</option>
                      <option :value="false">{{ t(`inventory.units.${line.product.unit}`) }}</option>
                    </select>
                    <span v-else class="text-xs text-muted">{{ t(`inventory.units.${line.product.unit}`) }}</span>
                  </div>
                  <p v-if="errors[`lines.${index}.quantity`]" class="mt-1 text-xs text-danger">{{ errors[`lines.${index}.quantity`] }}</p>
                </td>
                <td v-if="type === 'receipt'" class="px-3 py-2">
                  <input
                    v-model="line.unitCost"
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    class="h-9 w-28 rounded-lg border border-line px-2"
                    :aria-label="t('inventory.unit_cost')"
                    :class="{ 'border-danger': errors[`lines.${index}.unit_cost`] }"
                  />
                  <span class="mt-1 block text-xs text-muted">{{
                    line.inPacks ? packName(line.product) : t(`inventory.units.${line.product.unit}`)
                  }}</span>
                </td>
                <td v-if="withLots" class="px-3 py-2">
                  <template v-if="line.heldLot">
                    <span v-if="line.heldLot.number" class="block font-mono text-xs"
                      ><bdi>{{ line.heldLot.number }}</bdi></span
                    >
                    <span v-else class="block text-xs font-medium">{{ t('lots.no_lot') }}</span>
                    <LotExpiry
                      v-if="line.heldLot.expiresOn && line.heldLot.status"
                      class="mt-1 text-xs"
                      :expires-on="line.heldLot.expiresOn"
                      :status="line.heldLot.status"
                      :days-left="line.heldLot.daysLeft ?? 0"
                    />
                    <button
                      v-if="lines[index + 1]?.product.id !== line.product.id"
                      type="button"
                      class="mt-1.5 block text-xs font-medium text-primary hover:underline"
                      @click="anotherLot(index)"
                    >
                      {{ t('lots.found_lot') }}
                    </button>
                  </template>
                  <LotFields
                    v-else-if="line.product.tracks_lots"
                    v-model:lot="line.lotNumber"
                    v-model:expiry="line.expiresOn"
                    :lot-error="errors[`lines.${index}.lot_number`]"
                    :expiry-error="errors[`lines.${index}.expires_on`]"
                    :can-split="type === 'receipt' || lines[index + 1]?.product.id !== line.product.id"
                    @split="type === 'receipt' ? splitLine(lines, index) : anotherLot(index)"
                  />
                  <span v-else class="text-muted">—</span>
                </td>
                <td class="px-3 py-3 text-end" dir="ltr">
                  <template v-if="type === 'adjustment'">
                    <span
                      v-if="line.quantity !== '' && line.available !== null"
                      :class="Number(line.quantity) - Number(line.available) < 0 ? 'text-danger' : 'text-success'"
                    >
                      {{ Number(line.quantity) - Number(line.available) > 0 ? '+' : ''
                      }}{{ quantity(Number(line.quantity) - Number(line.available), line.product.unit, t) }}
                    </span>
                  </template>
                  <template v-else>{{ quantity(stockQuantity(line), line.product.unit, t) }}</template>
                </td>
                <td v-if="type === 'receipt'" class="px-3 py-3 text-end font-medium" dir="ltr">{{ format.money(lineTotal(line)) }}</td>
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
            </tbody>
            <tfoot v-if="type === 'receipt' && lines.length">
              <tr>
                <td :colspan="withLots ? 5 : 4" class="px-5 py-3 text-end text-sm text-muted">{{ t('inventory.total_before_vat') }}</td>
                <td colspan="2" class="px-3 py-3 text-end font-semibold" dir="ltr">{{ format.money(total) }}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <div class="p-4">
          <ProductPicker :exclude="lines.map((l) => l.product.id)" @pick="add" />
        </div>
      </AppCard>

      <AppCard>
        <AppTextarea v-model="header.notes" :label="t('inventory.notes')" :error="errors.notes" />
      </AppCard>
    </div>
  </form>
</template>
