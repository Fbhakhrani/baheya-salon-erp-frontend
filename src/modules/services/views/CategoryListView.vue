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
import { servicesApi } from '@/modules/services/api'
import type { ServiceCategory, ServiceDepartment } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

/** Categories of the service menu, edited in place: changes save when a field is left. */
const { t, locale } = useI18n()
const toast = useToast()
const session = useSession()
const canEdit = session.can('services.manage')

const categories = ref<ServiceCategory[] | null>(null)
/** Service departments: a category's department sets its seats for bookings and its cost center. */
const departments = ref<ServiceDepartment[]>([])
const local = useLocalName()
/** The table's order, by a column heading. */
const { sort, sorted: shown } = useSort(
  computed(() => categories.value ?? []),
  {},
)
const draft = reactive({ name_en: '', name_ar: '' })
const adding = ref(false)

onMounted(async () => {
  ;[categories.value, departments.value] = await Promise.all([servicesApi.categories(), servicesApi.departments()])
})

async function add(): Promise<void> {
  if (!draft.name_en.trim()) return
  adding.value = true
  try {
    const sortOrder = Math.max(0, ...(categories.value ?? []).map((c) => c.sort_order)) + 1
    const created = await servicesApi.createCategory({
      name_en: draft.name_en.trim(),
      name_ar: draft.name_ar.trim() || null,
      sort_order: sortOrder,
      is_active: true,
    })
    categories.value = [...(categories.value ?? []), created]
    Object.assign(draft, { name_en: '', name_ar: '' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    adding.value = false
  }
}

async function update(category: ServiceCategory, changes: Partial<ServiceCategory>): Promise<void> {
  if (changes.name_en !== undefined && !changes.name_en.trim()) return
  try {
    Object.assign(category, await servicesApi.updateCategory(category.id, changes))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

async function remove(category: ServiceCategory): Promise<void> {
  const name = (locale.value === 'ar' && category.name_ar) || category.name_en
  if (!(await ask.confirm(t('categories.confirm_delete', { name, count: category.services_count ?? 0 })))) return
  try {
    await servicesApi.removeCategory(category.id)
    categories.value = (categories.value ?? []).filter((c) => c.id !== category.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('categories.title')" :subtitle="t('categories.subtitle')">
      <template #actions>
        <AppButton :to="{ name: 'services.departments' }">{{ t('capacity.departments_title') }}</AppButton>
        <AppButton :to="{ name: 'services' }">{{ t('services.title') }}</AppButton>
      </template>
    </PageHeader>

    <AppCard :padded="false">
      <div v-if="!categories" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="w-24 px-4 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="sort_order" :label="t('categories.order')" />
              </th>
              <th class="px-4 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="name_en" :label="t('categories.name_en')" />
              </th>
              <th class="px-4 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="name_ar" :label="t('categories.name_ar')" />
              </th>
              <th class="px-4 py-3 text-start font-semibold">{{ t('capacity.department') }}</th>
              <th class="px-4 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="services_count" :label="t('services.title')" />
              </th>
              <th class="px-4 py-3 text-start font-semibold">
                <SortButton v-model:sort="sort" by="is_active" :label="t('common.active')" />
              </th>
              <th class="w-12" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="category in shown" :key="category.id" class="border-b border-line">
              <td class="px-4 py-2">
                <input
                  :value="category.sort_order"
                  type="number"
                  min="0"
                  dir="ltr"
                  class="h-9 w-16 rounded-lg border border-line px-2"
                  :disabled="!canEdit"
                  :aria-label="t('categories.order')"
                  @change="update(category, { sort_order: Number(($event.target as HTMLInputElement).value) })"
                />
              </td>
              <td class="px-4 py-2">
                <input
                  :value="category.name_en"
                  class="h-9 w-full rounded-lg border border-transparent px-2 hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('categories.name_en')"
                  @change="update(category, { name_en: ($event.target as HTMLInputElement).value })"
                />
              </td>
              <td class="px-4 py-2">
                <input
                  :value="category.name_ar"
                  dir="rtl"
                  class="h-9 w-full rounded-lg border border-transparent px-2 hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('categories.name_ar')"
                  @change="update(category, { name_ar: ($event.target as HTMLInputElement).value || null })"
                />
              </td>
              <td class="px-4 py-2">
                <select
                  :value="category.department_id ?? ''"
                  class="h-9 w-full min-w-40 rounded-lg border border-line bg-surface px-2"
                  :disabled="!canEdit"
                  :aria-label="t('capacity.department')"
                  @change="update(category, { department_id: ($event.target as HTMLSelectElement).value || null })"
                >
                  <option value="">—</option>
                  <option v-for="d in departments.filter((x) => x.is_active || x.id === category.department_id)" :key="d.id" :value="d.id">
                    {{ local(d) }}
                  </option>
                </select>
              </td>
              <td class="px-4 py-2 text-muted">
                <RouterLink
                  :to="{
                    name: 'services',
                    query: {
                      search: JSON.stringify({
                        fields: [
                          {
                            key: 'category',
                            values: [
                              {
                                label: category.name_en,
                                id: category.id,
                                names: { en: category.name_en, ar: category.name_ar ?? category.name_en },
                              },
                            ],
                          },
                        ],
                      }),
                    },
                  }"
                  class="hover:underline"
                  >{{ category.services_count ?? 0 }}</RouterLink
                >
              </td>
              <td class="px-4 py-2">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :checked="category.is_active"
                  :disabled="!canEdit"
                  :aria-label="t('common.active')"
                  @change="update(category, { is_active: ($event.target as HTMLInputElement).checked })"
                />
              </td>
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
        <AppButton type="submit" variant="primary" :icon="Plus" :loading="adding" :disabled="!draft.name_en.trim()">{{
          t('categories.add')
        }}</AppButton>
      </form>
    </AppCard>
  </div>
</template>
