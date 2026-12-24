<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useLocalName } from '@/composables/useLocalName'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { servicesApi } from '@/modules/services/api'
import type { Branch, ServiceCategory, ServiceDepartment } from '@/types/api'

/**
 * Seats of each department at each branch: how many clients it serves at once. A booking for
 * later needs a free seat of its service's department; walk-ins are never stopped. The
 * departments are the company's (kept in HR); service categories are put in one on Categories.
 */
const { t } = useI18n()
const toast = useToast()
const local = useLocalName()
const session = useSession()
const canEdit = session.can('services.manage')

const departments = ref<ServiceDepartment[] | null>(null)
const branches = ref<Branch[]>([])
const categories = ref<ServiceCategory[]>([])
const showAll = ref(false)

onMounted(async () => {
  ;[departments.value, branches.value, categories.value] = await Promise.all([
    servicesApi.departments(),
    servicesApi.branches(),
    servicesApi.categories(),
  ])
})

/** Departments that serve clients (with categories or seats) first; the rest on demand. */
const serving = (d: ServiceDepartment) => d.category_ids.length > 0 || Object.keys(d.seats).length > 0
const shown = computed(() => (departments.value ?? []).filter((d) => showAll.value || serving(d)))
const hidden = computed(() => (departments.value ?? []).filter((d) => !serving(d)).length)
const categoryNames = (d: ServiceDepartment) =>
  categories.value
    .filter((c) => d.category_ids.includes(c.id))
    .map((c) => local(c))
    .join(', ')

async function save(department: ServiceDepartment, branchId: string, value: string): Promise<void> {
  const seats = value.trim() === '' ? null : Math.max(0, Math.round(Number(value)))
  if (seats !== null && Number.isNaN(seats)) return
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
              <th class="px-4 py-3 text-start font-semibold">{{ t('capacity.department') }}</th>
              <th class="px-4 py-3 text-start font-semibold">{{ t('categories.title') }}</th>
              <th v-for="b in branches" :key="b.id" class="w-36 px-4 py-3 text-start font-semibold">
                {{ t('capacity.seats_at', { branch: local(b) }) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in shown" :key="d.id" class="border-b border-line">
              <td class="px-4 py-2 font-medium">{{ local(d) }}</td>
              <td class="px-4 py-2 text-muted">{{ categoryNames(d) || '—' }}</td>
              <td v-for="b in branches" :key="b.id" class="px-4 py-2">
                <input
                  :value="d.seats[b.id] ?? ''"
                  type="number"
                  min="0"
                  max="500"
                  dir="ltr"
                  :placeholder="t('capacity.no_limit')"
                  class="h-9 w-28 rounded-lg border border-line px-2"
                  :disabled="!canEdit"
                  :aria-label="`${local(d)}: ${t('capacity.seats_at', { branch: local(b) })}`"
                  @change="save(d, b.id, ($event.target as HTMLInputElement).value)"
                />
              </td>
            </tr>
            <tr v-if="shown.length === 0">
              <td :colspan="2 + branches.length" class="px-4 py-8 text-center text-muted">{{ t('capacity.none_yet') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="departments && hidden > 0" class="p-4">
        <button type="button" class="text-sm text-primary hover:underline" @click="showAll = !showAll">
          {{ showAll ? t('capacity.hide_other') : t('capacity.show_other', { count: hidden }) }}
        </button>
      </div>
    </AppCard>
  </div>
</template>
