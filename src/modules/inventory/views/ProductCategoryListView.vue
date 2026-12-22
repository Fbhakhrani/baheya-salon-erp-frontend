<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { useSort } from '@/composables/useSort'
import { ask } from '@/composables/useAsk'
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { inventoryApi } from '@/modules/inventory/api'
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import type { ProductCategory } from '@/types/api'

/** Product categories, edited in place. */
const { t, locale } = useI18n()
const toast = useToast()
const session = useSession()
const canEdit = session.can('inventory.manage')

const categories = ref<ProductCategory[] | null>(null)
/** The table's order, by a column heading. */
const { sort, sorted: shown } = useSort(
  computed(() => categories.value ?? []),
  {},
)
const draft = reactive({ name_en: '', name_ar: '' })

onMounted(async () => {
  categories.value = await inventoryApi.categories()
})

async function add(): Promise<void> {
  if (!draft.name_en.trim()) return
  try {
    const created = await inventoryApi.createCategory({
      name_en: draft.name_en.trim(),
      name_ar: draft.name_ar.trim() || null,
      sort_order: (categories.value?.length ?? 0) + 1,
    })
    categories.value = [...(categories.value ?? []), { ...created, products_count: 0 }]
    Object.assign(draft, { name_en: '', name_ar: '' })
  } catch (e) {
    toast.error(errorMessage(e, t('common.something_wrong')))
  }
}

async function update(category: ProductCategory, changes: Partial<ProductCategory>): Promise<void> {
  try {
    Object.assign(category, await inventoryApi.updateCategory(category.id, changes))
  } catch (e) {
    toast.error(errorMessage(e, t('common.something_wrong')))
  }
}

async function remove(category: ProductCategory): Promise<void> {
  const name = (locale.value === 'ar' && category.name_ar) || category.name_en
  if (!(await ask.confirm(t('inventory.confirm_delete_category', { name, count: category.products_count ?? 0 })))) return
  try {
    await inventoryApi.removeCategory(category.id)
    categories.value = (categories.value ?? []).filter((c) => c.id !== category.id)
  } catch (e) {
    toast.error(errorMessage(e, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.inventory')" />
    <InventoryTabs />
    <AppCard :padded="false">
      <div v-if="!categories" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="w-24 px-5 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="sort_order" :label="t('categories.order')" />
              </th>
              <th class="px-3 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="name_en" :label="t('categories.name_en')" />
              </th>
              <th class="px-3 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="name_ar" :label="t('categories.name_ar')" />
              </th>
              <th class="px-3 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="products_count" :label="t('inventory.products')" />
              </th>
              <th class="w-12" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="category in shown" :key="category.id" class="border-b border-line">
              <td class="px-5 py-2">
                <input
                  :value="category.sort_order"
                  type="number"
                  min="0"
                  dir="ltr"
                  :disabled="!canEdit"
                  class="h-9 w-16 rounded-lg border border-line px-2"
                  :aria-label="t('categories.order')"
                  @change="update(category, { sort_order: Number(($event.target as HTMLInputElement).value) })"
                />
              </td>
              <td class="px-3 py-2">
                <input
                  :value="category.name_en"
                  :disabled="!canEdit"
                  class="h-9 w-full rounded-lg border border-transparent px-2 enabled:hover:border-line"
                  :aria-label="t('categories.name_en')"
                  @change="update(category, { name_en: ($event.target as HTMLInputElement).value })"
                />
              </td>
              <td class="px-3 py-2">
                <input
                  :value="category.name_ar"
                  dir="rtl"
                  :disabled="!canEdit"
                  class="h-9 w-full rounded-lg border border-transparent px-2 enabled:hover:border-line"
                  :aria-label="t('categories.name_ar')"
                  @change="update(category, { name_ar: ($event.target as HTMLInputElement).value || null })"
                />
              </td>
              <td class="px-3 py-2 text-muted">{{ category.products_count ?? 0 }}</td>
              <td class="px-2 py-2">
                <button
                  v-if="canEdit"
                  type="button"
                  class="grid size-8 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
                  :aria-label="t('common.delete')"
                  @click="remove(category)"
                >
                  <Trash2 class="size-4" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <form v-if="canEdit && categories" class="flex flex-wrap items-center gap-2 p-4" @submit.prevent="add">
        <input
          v-model="draft.name_en"
          class="h-10 min-w-48 flex-1 rounded-lg border border-line px-3 text-sm"
          :placeholder="t('categories.name_en')"
        />
        <input
          v-model="draft.name_ar"
          dir="rtl"
          class="h-10 min-w-48 flex-1 rounded-lg border border-line px-3 text-sm"
          :placeholder="t('categories.name_ar')"
        />
        <AppButton type="submit" variant="primary" :icon="Plus" :disabled="!draft.name_en.trim()">{{ t('categories.add') }}</AppButton>
      </form>
    </AppCard>
  </div>
</template>
