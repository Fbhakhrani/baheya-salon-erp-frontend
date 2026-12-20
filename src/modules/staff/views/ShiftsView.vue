<script setup lang="ts">
import { CalendarClock, Pencil, Plus, Search, Trash2, Users } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { shiftsApi } from '@/modules/staff/api'
import AssignShiftDialog from '@/modules/staff/components/AssignShiftDialog.vue'
import ShiftDialog from '@/modules/staff/components/ShiftDialog.vue'
import { shiftMinutes, shiftName, shiftTimes } from '@/modules/staff/shifts'
import type { StaffShift } from '@/types/api'

/** The shifts staff work, how many are on each, and putting staff on them. */
const { t, locale } = useI18n()
const session = useSession()
const toast = useToast()
const canManage = computed(() => session.can('staff.manage'))

const shifts = ref<StaffShift[]>([])
const loading = ref(true)
const query = ref('')
const showInactive = ref(false)
const editing = ref<StaffShift | null>(null)
const editOpen = ref(false)
const assigning = ref<StaffShift | null>(null)
const assignOpen = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    shifts.value = await shiftsApi.list()
  } finally {
    loading.value = false
  }
}
onMounted(load)

const found = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return shifts.value
    .filter((s) => showInactive.value || s.is_active)
    .filter((s) => {
      const text = `${s.name_en} ${s.name_ar ?? ''} ${s.code} ${shiftTimes(s, t)}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
})
const onShifts = computed(() => shifts.value.reduce((n, s) => n + (s.staff_count ?? 0), 0))
const inactive = computed(() => shifts.value.filter((s) => !s.is_active).length)

function edit(s: StaffShift | null): void {
  editing.value = s
  editOpen.value = true
}
function assign(s: StaffShift): void {
  assigning.value = s
  assignOpen.value = true
}

async function remove(s: StaffShift): Promise<void> {
  try {
    await shiftsApi.remove(s.id)
    shifts.value = shifts.value.filter((x) => x.id !== s.id)
    toast.success(t('staff_shifts.deleted'))
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
  }
}

const hoursLabel = (s: StaffShift) => t('staff_shifts.length', { hours: Math.round((shiftMinutes(s) / 60) * 10) / 10 })
</script>

<template>
  <div>
    <PageHeader :title="t('staff_shifts.title')" :subtitle="t('staff_shifts.subtitle', { shifts: shifts.length, staff: onShifts })">
      <template #actions>
        <AppButton :to="{ name: 'staff' }">{{ t('staff.title') }}</AppButton>
        <AppButton v-if="canManage" variant="primary" :icon="Plus" @click="edit(null)">{{ t('staff_shifts.new') }}</AppButton>
      </template>
    </PageHeader>

    <AppCard :padded="false">
      <div class="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <div class="relative min-w-0 flex-1">
          <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            v-model="query"
            type="search"
            :aria-label="t('staff_shifts.search')"
            :placeholder="t('staff_shifts.search')"
            class="h-10 w-full rounded-lg border border-line ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <label v-if="inactive" class="flex items-center gap-2 text-sm text-ink-soft">
          <input v-model="showInactive" type="checkbox" class="size-4 accent-primary" />
          {{ t('staff_shifts.show_inactive', { n: inactive }) }}
        </label>
      </div>

      <div v-if="loading" class="grid place-items-center py-16"><AppSpinner /></div>
      <div v-else-if="!shifts.length" class="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <CalendarClock class="size-10 text-subtle" />
        <p class="max-w-md text-sm text-muted">{{ t('staff_shifts.empty') }}</p>
        <AppButton v-if="canManage" variant="primary" :icon="Plus" @click="edit(null)">{{ t('staff_shifts.new') }}</AppButton>
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-start text-xs text-muted">
            <tr>
              <th class="px-4 py-2.5 text-start font-medium">{{ t('staff_shifts.shift') }}</th>
              <th class="px-4 py-2.5 text-start font-medium">{{ t('staff_shifts.times') }}</th>
              <th class="hidden px-4 py-2.5 text-start font-medium md:table-cell">{{ t('staff_shifts.hours') }}</th>
              <th class="px-4 py-2.5 text-start font-medium">{{ t('staff_shifts.staff') }}</th>
              <th class="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="s in found" :key="s.id" class="hover:bg-surface-muted/60">
              <td class="px-4 py-3">
                <span class="flex items-center gap-2">
                  <span class="size-2.5 shrink-0 rounded-full" :style="{ background: s.color ?? 'var(--color-line-strong)' }" />
                  <span class="font-medium text-ink">{{ shiftName(s, locale) }}</span>
                  <AppBadge v-if="!s.is_active">{{ t('common.inactive') }}</AppBadge>
                </span>
                <span class="ms-4.5 font-mono text-xs text-muted">{{ s.code }}</span>
              </td>
              <td class="px-4 py-3 whitespace-nowrap" dir="ltr">{{ shiftTimes(s, t) }}</td>
              <td class="hidden px-4 py-3 text-muted md:table-cell">{{ hoursLabel(s) }}</td>
              <td class="px-4 py-3">
                <span class="inline-flex items-center gap-1.5" :class="s.staff_count ? 'text-ink' : 'text-subtle'"
                  ><Users class="size-3.5" /> {{ s.staff_count ?? 0 }}</span
                >
              </td>
              <td class="px-4 py-3">
                <div v-if="canManage" class="flex justify-end gap-1.5">
                  <AppButton size="sm" :icon="Users" @click="assign(s)">{{ t('staff_shifts.assign') }}</AppButton>
                  <AppButton size="sm" variant="ghost" :icon="Pencil" :aria-label="t('common.edit')" @click="edit(s)" />
                  <AppButton
                    v-if="!s.staff_count"
                    size="sm"
                    variant="ghost"
                    :icon="Trash2"
                    :aria-label="t('common.delete')"
                    @click="remove(s)"
                  />
                </div>
              </td>
            </tr>
            <tr v-if="!found.length">
              <td colspan="5" class="px-4 py-10 text-center text-sm text-muted">{{ t('common.no_results') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <ShiftDialog v-model:open="editOpen" :shift="editing" @saved="load" />
    <AssignShiftDialog v-model:open="assignOpen" :shift="assigning" :shifts="shifts" @assigned="load" />
  </div>
</template>
