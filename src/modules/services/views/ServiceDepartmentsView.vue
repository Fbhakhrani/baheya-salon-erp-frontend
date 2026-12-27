<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { ask } from '@/composables/useAsk'
import { useLocalName } from '@/composables/useLocalName'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { servicesApi } from '@/modules/services/api'
import type { Branch, ServiceCategory, ServiceDepartment } from '@/types/api'

/**
 * Service departments (apart from HR's) and their seats at each branch: how many clients each
 * serves at once. A booking for later needs a free seat of its service's department; walk-ins are
 * never stopped. Service categories are put in a department on Categories. Each department is
 * also the cost center of its services in the books. Edited in place.
 */
const { t } = useI18n()
const toast = useToast()
const local = useLocalName()
const session = useSession()
const canEdit = session.can('services.manage')

const departments = ref<ServiceDepartment[] | null>(null)
const branches = ref<Branch[]>([])
const categories = ref<ServiceCategory[]>([])
const draft = reactive({ name_en: '', name_ar: '' })
const adding = ref(false)

onMounted(async () => {
  ;[departments.value, branches.value, categories.value] = await Promise.all([
    servicesApi.departments(),
    servicesApi.branches(),
    servicesApi.categories(),
  ])
})

const sorted = computed(() =>
  [...(departments.value ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.name_en.localeCompare(b.name_en)),
)
const categoryNames = (d: ServiceDepartment) =>
  categories.value
    .filter((c) => d.category_ids.includes(c.id))
    .map((c) => local(c))
    .join(', ')

async function add(): Promise<void> {
  if (!draft.name_en.trim()) return
  adding.value = true
  try {
    const created = await servicesApi.createDepartment({ name_en: draft.name_en.trim(), name_ar: draft.name_ar.trim() || null })
    departments.value = [...(departments.value ?? []), created]
    Object.assign(draft, { name_en: '', name_ar: '' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    adding.value = false
  }
}

async function update(department: ServiceDepartment, changes: Partial<ServiceDepartment>): Promise<void> {
  if (changes.name_en !== undefined && !changes.name_en.trim()) return
  try {
    Object.assign(department, await servicesApi.updateDepartment(department.id, changes))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

async function remove(department: ServiceDepartment): Promise<void> {
  if (!(await ask.confirm(t('capacity.confirm_delete', { name: local(department), count: department.category_ids.length })))) return
  try {
    await servicesApi.removeDepartment(department.id)
    departments.value = (departments.value ?? []).filter((d) => d.id !== department.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

async function saveSeats(department: ServiceDepartment, branchId: string, input: HTMLInputElement): Promise<void> {
  const value = input.value.trim()
  const seats = value === '' ? null : Number(value)
  // Whole seats from 0 to 500; anything else is refused and the box goes back to what is saved.
  if (seats !== null && (!Number.isInteger(seats) || seats < 0 || seats > 500)) {
    toast.error(t('capacity.seats_invalid'))
    input.value = String(department.seats[branchId] ?? '')
    return
  }
  try {
    department.seats = await servicesApi.saveSeats(department.id, { [branchId]: seats })
    toast.success(t('capacity.saved'))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('capacity.departments_title')" :subtitle="t('capacity.departments_subtitle')">
      <template #actions>
        <AppButton :to="{ name: 'services.categories' }">{{ t('categories.title') }}</AppButton>
        <AppButton :to="{ name: 'bookings.capacity' }">{{ t('capacity.board') }}</AppButton>
      </template>
    </PageHeader>

    <AppCard :padded="false">
      <div v-if="!departments" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="w-20 px-4 py-3 text-start font-semibold">{{ t('categories.order') }}</th>
              <th class="px-4 py-3 text-start font-semibold">{{ t('categories.name_en') }}</th>
              <th class="px-4 py-3 text-start font-semibold">{{ t('categories.name_ar') }}</th>
              <th class="px-4 py-3 text-start font-semibold">{{ t('categories.title') }}</th>
              <th v-for="b in branches" :key="b.id" class="w-32 px-4 py-3 text-start font-semibold">
                {{ t('capacity.seats_at', { branch: local(b) }) }}
              </th>
              <th class="w-20 px-4 py-3 text-start font-semibold">{{ t('common.active') }}</th>
              <th class="w-12" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in sorted" :key="d.id" class="border-b border-line">
              <td class="px-4 py-2">
                <input
                  :value="d.sort_order"
                  type="number"
                  min="0"
                  dir="ltr"
                  class="h-9 w-14 rounded-lg border border-line px-2"
                  :disabled="!canEdit"
                  :aria-label="t('categories.order')"
                  @change="update(d, { sort_order: Number(($event.target as HTMLInputElement).value) })"
                />
              </td>
              <td class="px-4 py-2">
                <input
                  :value="d.name_en"
                  class="h-9 w-full min-w-36 rounded-lg border border-transparent px-2 font-medium hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('categories.name_en')"
                  @change="update(d, { name_en: ($event.target as HTMLInputElement).value.trim() })"
                />
              </td>
              <td class="px-4 py-2">
                <input
                  :value="d.name_ar"
                  dir="rtl"
                  class="h-9 w-full min-w-32 rounded-lg border border-transparent px-2 hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('categories.name_ar')"
                  @change="update(d, { name_ar: ($event.target as HTMLInputElement).value || null })"
                />
              </td>
              <td class="px-4 py-2 text-muted">{{ categoryNames(d) || '—' }}</td>
              <td v-for="b in branches" :key="b.id" class="px-4 py-2">
                <input
                  :value="d.seats[b.id] ?? ''"
                  type="number"
                  min="0"
                  max="500"
                  dir="ltr"
                  :placeholder="t('capacity.no_limit')"
                  class="h-9 w-24 rounded-lg border border-line px-2"
                  :disabled="!canEdit"
                  :aria-label="`${d.name_en}: ${t('capacity.seats_at', { branch: local(b) })}`"
                  @change="saveSeats(d, b.id, $event.target as HTMLInputElement)"
                />
              </td>
              <td class="px-4 py-2">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :checked="d.is_active"
                  :disabled="!canEdit"
                  :aria-label="t('common.active')"
                  @change="update(d, { is_active: ($event.target as HTMLInputElement).checked })"
                />
              </td>
              <td class="px-2 py-2">
                <button
                  v-if="canEdit"
                  type="button"
                  class="grid size-8 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
                  :aria-label="t('common.delete')"
                  @click="remove(d)"
                >
                  <Trash2 class="size-4" />
                </button>
              </td>
            </tr>
            <tr v-if="sorted.length === 0">
              <td :colspan="6 + branches.length" class="px-4 py-8 text-center text-muted">{{ t('capacity.none_yet') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <form v-if="canEdit && departments" class="flex flex-wrap items-center gap-2 p-4" @submit.prevent="add">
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
          t('capacity.add_department')
        }}</AppButton>
      </form>
    </AppCard>
  </div>
</template>
