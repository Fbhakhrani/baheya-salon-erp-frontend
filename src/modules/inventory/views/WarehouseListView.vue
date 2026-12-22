<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { useSort } from '@/composables/useSort'
import { Plus } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { inventoryApi } from '@/modules/inventory/api'
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import type { Warehouse } from '@/types/api'

/** Branch warehouses come with their branch; central stores are added here. */
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const canEdit = session.can('inventory.manage')

const warehouses = ref<Warehouse[] | null>(null)
/** The table's order, by a column heading. */
const { sort, sorted: shown } = useSort(
  computed(() => warehouses.value ?? []),
  {},
)
const draft = reactive({ code: '', name_en: '', name_ar: '' })
const error = ref('')
const adding = ref(false)

onMounted(async () => {
  warehouses.value = await inventoryApi.warehouses()
})

async function add(): Promise<void> {
  adding.value = true
  error.value = ''
  try {
    const created = await inventoryApi.createWarehouse({ code: draft.code, name_en: draft.name_en, name_ar: draft.name_ar || null })
    warehouses.value = [...(warehouses.value ?? []), created]
    Object.assign(draft, { code: '', name_en: '', name_ar: '' })
  } catch (e) {
    error.value = Object.values(validationErrors(e)?.errors ?? {})[0]?.[0] ?? errorMessage(e, t('common.something_wrong'))
  } finally {
    adding.value = false
  }
}

async function update(warehouse: Warehouse, changes: Partial<Warehouse>): Promise<void> {
  try {
    Object.assign(warehouse, await inventoryApi.updateWarehouse(warehouse.id, changes))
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
      <div v-if="!warehouses" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="w-24 px-5 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="code" :label="t('inventory.code')" />
              </th>
              <th class="px-3 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="name_en" :label="t('services.name_en')" />
              </th>
              <th class="px-3 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="name_ar" :label="t('services.name_ar')" />
              </th>
              <th class="px-3 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="is_central" :label="t('inventory.kind')" />
              </th>
              <th class="px-5 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="is_active" :label="t('common.active')" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="warehouse in shown" :key="warehouse.id" class="border-b border-line">
              <td class="px-5 py-2 font-mono text-xs">{{ warehouse.code }}</td>
              <td class="px-3 py-2">
                <input
                  :value="warehouse.name_en"
                  :disabled="!canEdit || !warehouse.is_central"
                  class="h-9 w-full rounded-lg border border-transparent px-2 enabled:hover:border-line"
                  :aria-label="t('services.name_en')"
                  @change="update(warehouse, { name_en: ($event.target as HTMLInputElement).value })"
                />
              </td>
              <td class="px-3 py-2">
                <input
                  :value="warehouse.name_ar"
                  dir="rtl"
                  :disabled="!canEdit || !warehouse.is_central"
                  class="h-9 w-full rounded-lg border border-transparent px-2 enabled:hover:border-line"
                  :aria-label="t('services.name_ar')"
                  @change="update(warehouse, { name_ar: ($event.target as HTMLInputElement).value || null })"
                />
              </td>
              <td class="px-3 py-2">
                <AppBadge :tone="warehouse.is_central ? 'info' : 'neutral'">{{
                  warehouse.is_central ? t('inventory.central_store') : t('inventory.branch_warehouse')
                }}</AppBadge>
              </td>
              <td class="px-5 py-2">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :checked="warehouse.is_active"
                  :disabled="!canEdit"
                  :aria-label="t('common.active')"
                  @change="update(warehouse, { is_active: ($event.target as HTMLInputElement).checked })"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <form v-if="canEdit && warehouses" class="flex flex-wrap items-center gap-2 p-4" @submit.prevent="add">
        <input
          v-model="draft.code"
          dir="ltr"
          class="h-10 w-28 rounded-lg border border-line px-3 text-sm uppercase"
          :placeholder="t('inventory.code')"
        />
        <input
          v-model="draft.name_en"
          class="h-10 min-w-48 flex-1 rounded-lg border border-line px-3 text-sm"
          :placeholder="t('services.name_en')"
        />
        <input
          v-model="draft.name_ar"
          dir="rtl"
          class="h-10 min-w-48 flex-1 rounded-lg border border-line px-3 text-sm"
          :placeholder="t('services.name_ar')"
        />
        <AppButton type="submit" variant="primary" :icon="Plus" :loading="adding" :disabled="!draft.code || !draft.name_en">{{
          t('inventory.add_central_store')
        }}</AppButton>
        <p v-if="error" class="w-full text-sm text-danger">{{ error }}</p>
      </form>
      <p class="border-t border-line px-5 py-3 text-xs text-muted">{{ t('inventory.warehouses_hint') }}</p>
    </AppCard>
  </div>
</template>
