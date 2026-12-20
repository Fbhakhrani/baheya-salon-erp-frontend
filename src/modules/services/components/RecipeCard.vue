<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { inventoryApi } from '@/modules/inventory/api'
import ProductPicker from '@/modules/inventory/components/ProductPicker.vue'
import type { Product, RecipeLine } from '@/types/api'

/**
 * The products one service uses. Their cost at average purchase cost is the service's
 * materials cost. Saved on its own, separately from the service form.
 */
const props = defineProps<{ serviceId: string; canEdit: boolean }>()
const emit = defineEmits<{ saved: [] }>()

const { t, locale } = useI18n()
const toast = useToast()
const format = useFormat()

const lines = ref<{ product: RecipeLine['product']; quantity: string; cost: string | null }[]>([])
const totalCost = ref<string | null>(null)
const saved = ref('[]')
const saving = ref(false)
const error = ref('')

const snapshot = () => JSON.stringify(lines.value.map((l) => [l.product.id, Number(l.quantity)]))
const dirty = computed(() => snapshot() !== saved.value)

function apply(result: { data: RecipeLine[]; total_cost: string | null }): void {
  lines.value = result.data.map((line) => ({ ...line, quantity: String(Number(line.quantity)) }))
  totalCost.value = result.total_cost
  saved.value = snapshot()
}

onMounted(async () => apply(await inventoryApi.recipe(props.serviceId)))

function add(product: Product): void {
  lines.value.push({ product, quantity: '1', cost: null })
}

async function save(): Promise<void> {
  saving.value = true
  error.value = ''
  try {
    apply(
      await inventoryApi.saveRecipe(
        props.serviceId,
        lines.value.map((l) => ({ product_id: l.product.id, quantity: String(l.quantity) })),
      ),
    )
    toast.success(t('recipe.saved'))
    emit('saved')
  } catch (e) {
    error.value = Object.values(validationErrors(e)?.errors ?? {})[0]?.[0] ?? errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}

const name = (p: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && p.name_ar) || p.name_en
</script>

<template>
  <AppCard :title="t('recipe.title')" :padded="false">
    <template v-if="canEdit" #actions>
      <AppButton size="sm" variant="primary" :disabled="!dirty" :loading="saving" @click="save">{{ t('recipe.save') }}</AppButton>
    </template>

    <p v-if="!lines.length" class="px-5 pt-4 text-sm text-muted">{{ t('recipe.empty') }}</p>
    <div v-else class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-line text-xs text-muted">
            <th class="px-5 py-2.5 text-start font-semibold">{{ t('inventory.product') }}</th>
            <th class="px-3 py-2.5 text-start font-semibold">{{ t('recipe.per_service') }}</th>
            <th v-if="totalCost !== null" class="px-3 py-2.5 text-end font-semibold">{{ t('recipe.cost') }}</th>
            <th v-if="canEdit" class="w-10" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, index) in lines" :key="line.product.id" class="border-b border-line">
            <td class="px-5 py-2">
              <RouterLink :to="{ name: 'inventory.products.edit', params: { id: line.product.id } }" class="hover:underline">{{
                name(line.product)
              }}</RouterLink>
            </td>
            <td class="px-3 py-2">
              <span class="flex items-center gap-2">
                <input
                  v-model="line.quantity"
                  type="number"
                  min="0"
                  step="0.001"
                  dir="ltr"
                  :disabled="!canEdit"
                  class="h-9 w-24 rounded-lg border border-line px-2"
                  :aria-label="t('inventory.quantity')"
                />
                <span class="text-xs text-muted">{{ t(`inventory.units.${line.product.unit}`) }}</span>
              </span>
            </td>
            <td v-if="totalCost !== null" class="px-3 py-2 text-end text-muted" dir="ltr">
              {{ line.cost === null ? '—' : format.money(line.cost) }}
            </td>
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
        </tbody>
        <tfoot v-if="totalCost !== null">
          <tr>
            <td :colspan="2" class="px-5 py-2.5 text-end text-sm text-muted">{{ t('recipe.materials_cost') }}</td>
            <td class="px-3 py-2.5 text-end font-semibold" dir="ltr">{{ dirty ? '…' : format.money(totalCost) }}</td>
            <td v-if="canEdit" />
          </tr>
        </tfoot>
      </table>
    </div>

    <div v-if="canEdit" class="p-4">
      <ProductPicker :filters="['active', 'used_in_services']" :exclude="lines.map((l) => l.product.id)" @pick="add" />
      <p v-if="error" class="mt-2 text-sm text-danger">{{ error }}</p>
    </div>
  </AppCard>
</template>
