<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { accountingApi, type AssetCategory } from '@/modules/accounting/api'
import { inventoryApi, type ProductInput } from '@/modules/inventory/api'
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import ProductLotsCard from '@/modules/inventory/components/ProductLotsCard.vue'
import MoveReference from '@/modules/inventory/components/MoveReference.vue'
import { quantity } from '@/modules/inventory/format'
import type { Paginated, Product, ProductCategory, StockMove } from '@/types/api'

const props = defineProps<{ id?: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const toast = useToast()
const session = useSession()
const format = useFormat()

const canEdit = computed(() => session.can('inventory.manage'))
const product = ref<Product | null>(null)
const categories = ref<ProductCategory[]>([])
const assetCategories = ref<AssetCategory[]>([])
const moves = ref<Paginated<StockMove> | null>(null)
const loading = ref(true)
const saving = ref(false)
const errors = ref<Record<string, string>>({})

const form = reactive<ProductInput>({
  code: '',
  barcode: '',
  category_id: null,
  name_en: '',
  name_ar: '',
  unit: 'piece',
  purchase_unit_en: '',
  purchase_unit_ar: '',
  purchase_factor: '1',
  kind: 'consumable',
  asset_category_id: null,
  used_in_services: true,
  sold_to_clients: false,
  sale_price: null,
  reorder_level: null,
  is_active: true,
  tracks_lots: false,
})

const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''

async function loadMoves(page = 1): Promise<void> {
  if (props.id) moves.value = await inventoryApi.moves(props.id, page)
}

onMounted(async () => {
  ;[categories.value, assetCategories.value] = await Promise.all([inventoryApi.categories(), accountingApi.assetCategories()])
  if (props.id) {
    product.value = await inventoryApi.product(props.id)
    Object.assign(form, product.value)
    await loadMoves()
  }
  loading.value = false
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const input: ProductInput = {
    ...form,
    asset_category_id: form.kind === 'asset' ? form.asset_category_id : null,
    purchase_factor: String(form.purchase_factor),
    sale_price: form.sold_to_clients && form.sale_price !== null && form.sale_price !== '' ? String(form.sale_price) : null,
    reorder_level: form.reorder_level === null || form.reorder_level === '' ? null : String(form.reorder_level),
  }
  try {
    const saved = props.id ? await inventoryApi.updateProduct(props.id, input) : await inventoryApi.createProduct(input)
    toast.success(props.id ? t('inventory.product_saved') : t('inventory.product_created', { code: saved.code }))
    if (props.id) product.value = saved
    else await router.replace({ name: 'inventory.products.edit', params: { id: saved.id } })
  } catch (error) {
    // The field messages sit beside their fields, some far down the page: the first also shows
    // at the top, under Save, and stays there.
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.id || !(await ask.confirm(t('inventory.confirm_delete', { name: local(form.name_en, form.name_ar) })))) return
  try {
    await inventoryApi.removeProduct(props.id)
    await router.push({ name: 'inventory.products' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

const unitLabel = computed(() => t(`inventory.units.${form.unit}`))
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader
      :title="id ? local(form.name_en, form.name_ar) || t('inventory.product') : t('inventory.new_product')"
      :subtitle="product?.code"
    >
      <template #actions>
        <AppButton v-if="id && canEdit" variant="ghost" :icon="Trash2" @click="remove">{{ t('common.delete') }}</AppButton>
        <AppButton :to="{ name: 'inventory.products' }">{{ canEdit ? t('common.cancel') : t('common.back') }}</AppButton>
        <AppButton v-if="canEdit" type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>
    <InventoryTabs />
    <p v-if="Object.keys(errors).length" class="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
      {{ Object.values(errors)[0] }}
    </p>

    <PageLoader v-if="loading" />
    <fieldset v-else :disabled="!canEdit" class="grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
      <div class="space-y-6 xl:col-span-2">
        <AppCard :title="t('inventory.details')">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput v-model="form.name_en" :label="t('services.name_en')" required :error="errors.name_en" />
            <AppInput v-model="form.name_ar" :label="t('services.name_ar')" dir="rtl" :error="errors.name_ar" />
            <AppInput v-model="form.code" :label="t('inventory.code')" dir="ltr" :hint="t('inventory.code_hint')" :error="errors.code" />
            <AppInput v-model="form.barcode" :label="t('inventory.barcode')" dir="ltr" :error="errors.barcode" />
            <AppSelect
              v-model="form.category_id"
              :label="t('services.category')"
              :placeholder="t('common.none')"
              :options="categories.map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) }))"
            />
          </div>
        </AppCard>

        <AppCard :title="t('inventory.units_and_packs')">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppSelect
              v-model="form.unit"
              :label="t('inventory.stock_unit')"
              :hint="t('inventory.stock_unit_hint')"
              :options="(['g', 'ml', 'piece'] as const).map((u) => ({ value: u, label: t(`inventory.unit_names.${u}`) }))"
              :error="errors.unit"
            />
            <AppInput
              v-model="form.reorder_level"
              type="number"
              min="0"
              dir="ltr"
              :label="t('inventory.reorder_level', { unit: unitLabel })"
              :hint="t('inventory.reorder_hint')"
              :error="errors.reorder_level"
            />
            <AppInput
              v-model="form.purchase_unit_en"
              :label="t('inventory.pack_en')"
              placeholder="Tube 60 g"
              :error="errors.purchase_unit_en"
            />
            <AppInput v-model="form.purchase_unit_ar" :label="t('inventory.pack_ar')" dir="rtl" :error="errors.purchase_unit_ar" />
            <AppInput
              v-model="form.purchase_factor"
              type="number"
              min="0"
              step="0.001"
              dir="ltr"
              :label="t('inventory.pack_size', { unit: unitLabel })"
              :hint="t('inventory.pack_size_hint')"
              :error="errors.purchase_factor"
            />
          </div>
        </AppCard>

        <AppCard v-if="moves" :title="t('inventory.moves')" :padded="false">
          <p v-if="!moves.data.length" class="p-5 text-sm text-muted">{{ t('inventory.no_moves') }}</p>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-sm whitespace-nowrap">
              <thead>
                <tr class="border-b border-line text-xs text-muted">
                  <th class="px-5 py-2.5 text-start font-semibold">{{ t('inventory.date') }}</th>
                  <th class="px-3 py-2.5 text-start font-semibold">{{ t('inventory.operation') }}</th>
                  <th class="px-3 py-2.5 text-start font-semibold">{{ t('inventory.warehouse') }}</th>
                  <th class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.quantity') }}</th>
                  <th class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.balance') }}</th>
                  <th v-if="session.can('costing.view')" class="px-5 py-2.5 text-end font-semibold">{{ t('inventory.value') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="move in moves.data" :key="move.id" class="border-b border-line last:border-0">
                  <td class="px-5 py-2.5 text-muted">{{ format.date(move.created_at) }}</td>
                  <td class="px-3 py-2.5">
                    <MoveReference :move="move" />
                  </td>
                  <td class="px-3 py-2.5">{{ local(move.warehouse?.name_en, move.warehouse?.name_ar) }}</td>
                  <td
                    class="px-3 py-2.5 text-end font-medium"
                    :class="Number(move.quantity) < 0 ? 'text-danger' : 'text-success'"
                    dir="ltr"
                  >
                    {{ Number(move.quantity) > 0 ? '+' : '' }}{{ quantity(move.quantity, form.unit, t) }}
                  </td>
                  <td class="px-3 py-2.5 text-end text-muted" dir="ltr">{{ quantity(move.balance_after, form.unit, t) }}</td>
                  <td v-if="session.can('costing.view')" class="px-5 py-2.5 text-end" dir="ltr">{{ format.money(move.value ?? 0) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="moves.meta.last_page > 1" class="flex justify-end gap-2 border-t border-line px-5 py-2.5">
            <AppButton size="sm" :disabled="moves.meta.current_page <= 1" @click="loadMoves(moves.meta.current_page - 1)">{{
              t('common.previous')
            }}</AppButton>
            <AppButton
              size="sm"
              :disabled="moves.meta.current_page >= moves.meta.last_page"
              @click="loadMoves(moves.meta.current_page + 1)"
              >{{ t('common.next') }}</AppButton
            >
          </div>
        </AppCard>
      </div>

      <div class="space-y-6">
        <AppCard v-if="product" :title="t('inventory.stock')">
          <dl class="space-y-2 text-sm">
            <div v-for="row in product.stock ?? []" :key="row.warehouse.id" class="flex justify-between gap-3">
              <dt class="text-ink-soft">{{ local(row.warehouse.name_en, row.warehouse.name_ar) }}</dt>
              <dd :class="{ 'text-danger': Number(row.quantity) < 0 }" dir="ltr">{{ quantity(row.quantity, product.unit, t) }}</dd>
            </div>
            <p v-if="!product.stock?.length" class="text-muted">{{ t('inventory.no_stock') }}</p>
            <div class="flex justify-between gap-3 border-t border-line pt-2 font-semibold">
              <dt>{{ t('inventory.total') }}</dt>
              <dd dir="ltr">{{ quantity(product.on_hand, product.unit, t) }}</dd>
            </div>
            <template v-if="product.average_cost !== undefined">
              <div class="flex justify-between gap-3 text-muted">
                <dt>{{ t('inventory.average_cost') }}</dt>
                <dd dir="ltr">{{ format.money(product.average_cost) }} / {{ unitLabel }}</dd>
              </div>
              <div class="flex justify-between gap-3 text-muted">
                <dt>{{ t('inventory.stock_value') }}</dt>
                <dd dir="ltr">{{ format.money(product.stock_value ?? 0) }}</dd>
              </div>
            </template>
          </dl>
        </AppCard>

        <ProductLotsCard v-if="product" :key="product.id + String(product.tracks_lots)" :product-id="product.id" :unit="product.unit" />

        <AppCard :title="t('inventory.use')">
          <div class="space-y-3">
            <fieldset class="space-y-2">
              <legend class="mb-1 text-sm font-medium text-ink">{{ t('custody.kind') }}</legend>
              <label
                v-for="k in ['consumable', 'custody', 'asset'] as const"
                :key="k"
                class="flex cursor-pointer gap-3 rounded-lg border p-3 text-sm"
                :class="form.kind === k ? 'border-primary bg-primary/5' : 'border-line hover:bg-surface-muted'"
              >
                <input v-model="form.kind" type="radio" name="kind" :value="k" class="mt-0.5 accent-(--color-primary)" />
                <span>
                  <span class="block font-medium">{{ t(`custody.kinds.${k}`) }}</span>
                  <span class="block text-xs text-muted">{{ t(`custody.kinds.${k}_hint`) }}</span>
                </span>
              </label>
            </fieldset>
            <template v-if="form.kind === 'asset'">
              <AppSelect
                v-model="form.asset_category_id"
                :label="t('assets.asset_category')"
                :options="[
                  { value: null, label: t('assets.pick_category') },
                  ...assetCategories
                    .filter((c) => c.is_active || c.id === form.asset_category_id)
                    .map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) })),
                ]"
                :error="errors.asset_category_id"
                required
              />
              <p class="text-xs text-muted">{{ t('custody.kinds.asset_receipt_hint') }}</p>
              <p v-if="errors.kind" class="text-xs text-danger">{{ errors.kind }}</p>
            </template>
            <template v-else>
              <AppCheckbox
                v-model="form.used_in_services"
                :label="t('inventory.in_services')"
                :description="t('inventory.in_services_hint')"
              />
              <AppCheckbox v-model="form.sold_to_clients" :label="t('inventory.retail')" :description="t('inventory.retail_hint')" />
              <AppInput
                v-if="form.sold_to_clients"
                v-model="form.sale_price"
                type="number"
                min="0"
                step="0.01"
                dir="ltr"
                :label="t('inventory.sale_price')"
                :error="errors.sale_price"
              />
              <div>
                <AppCheckbox v-model="form.tracks_lots" :label="t('lots.track')" :description="t('lots.track_hint')" />
                <p v-if="errors.tracks_lots" class="mt-1 text-xs text-danger">{{ errors.tracks_lots }}</p>
              </div>
            </template>
            <AppCheckbox v-model="form.is_active" :label="t('common.active')" />
          </div>
        </AppCard>
      </div>
    </fieldset>
  </form>
</template>
