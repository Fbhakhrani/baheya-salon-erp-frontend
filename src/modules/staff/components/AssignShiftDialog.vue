<script setup lang="ts">
import { Search } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { useToast } from '@/composables/useToast'
import { shiftsApi, staffApi } from '@/modules/staff/api'
import DaysOffPicker from '@/modules/staff/components/DaysOffPicker.vue'
import { shiftName, shiftTimes } from '@/modules/staff/shifts'
import type { DayKey, StaffMember, StaffShift } from '@/types/api'

/**
 * Puts many staff on a shift at once, with the same days off: search, tick, save. Shows
 * where each person is now, so moving someone is a deliberate choice.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ shift: StaffShift | null; shifts: StaffShift[] }>()
const emit = defineEmits<{ assigned: [] }>()

const { t, locale } = useI18n()
const toast = useToast()
const PAGE = 100

const staff = ref<StaffMember[]>([])
const loading = ref(false)
const saving = ref(false)
const query = ref('')
const show = ref<'all' | 'unassigned' | 'here'>('all')
const picked = ref<Set<string>>(new Set())
const daysOff = ref<DayKey[]>([])
const shown = ref(PAGE)
const error = ref('')

watch(open, async (o) => {
  if (!o) return
  query.value = ''
  show.value = 'all'
  picked.value = new Set()
  daysOff.value = []
  shown.value = PAGE
  error.value = ''
  loading.value = true
  try {
    staff.value = await staffApi.allActive()
  } finally {
    loading.value = false
  }
})

const byShift = computed(() => new Map(props.shifts.map((s) => [s.id, s])))
const local = (m: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && m.name_ar) || m.name_en

const found = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return staff.value.filter((m) => {
    if (show.value === 'unassigned' && m.schedule_mode === 'shift') return false
    if (show.value === 'here' && m.shift_id !== props.shift?.id) return false
    const text = `${m.name_en} ${m.name_ar ?? ''} ${m.code} ${m.job_title_en ?? ''} ${m.job_title_ar ?? ''}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
})
watch([query, show], () => (shown.value = PAGE))

const allShownPicked = computed(() => found.value.length > 0 && found.value.every((m) => picked.value.has(m.id)))
function toggleAll(): void {
  const next = new Set(picked.value)
  const on = !allShownPicked.value
  for (const m of found.value) {
    if (on) next.add(m.id)
    else next.delete(m.id)
  }
  picked.value = next
}
function toggle(id: string): void {
  const next = new Set(picked.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  picked.value = next
}

const now = (m: StaffMember) => {
  if (m.schedule_mode === 'shift' && m.shift_id) {
    const s = byShift.value.get(m.shift_id)
    return s ? shiftName(s, locale.value) : t('staff_schedule.shift')
  }
  return m.schedule_mode === 'manual' ? t('staff_schedule.manual') : t('staff_schedule.branch')
}

async function save(): Promise<void> {
  if (!props.shift || !picked.value.size) return
  saving.value = true
  error.value = ''
  try {
    const n = await shiftsApi.assign(props.shift.id, [...picked.value], daysOff.value)
    toast.success(t('staff_shifts.assigned', { n, shift: shiftName(props.shift, locale.value) }))
    emit('assigned')
    open.value = false
  } catch (e) {
    const invalid = validationErrors(e)
    error.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="shift ? t('staff_shifts.assign_title', { shift: shiftName(shift, locale) }) : ''" size="lg">
    <div class="space-y-4">
      <p v-if="shift" class="text-sm text-muted" dir="auto">{{ shiftTimes(shift, t) }}</p>

      <div>
        <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('staff_shifts.days_off') }}</span>
        <DaysOffPicker v-model="daysOff" />
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <div class="relative min-w-0 flex-1">
          <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            v-model="query"
            type="search"
            autocomplete="off"
            :aria-label="t('pos.booking.search_staff')"
            :placeholder="t('pos.booking.search_staff')"
            class="h-10 w-full rounded-lg border border-line ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <select v-model="show" class="h-10 rounded-lg border border-line bg-surface px-3 text-sm" :aria-label="t('staff_shifts.show')">
          <option value="all">{{ t('staff_shifts.show_all') }}</option>
          <option value="unassigned">{{ t('staff_shifts.show_unassigned') }}</option>
          <option value="here">{{ t('staff_shifts.show_here') }}</option>
        </select>
      </div>

      <div v-if="loading" class="grid place-items-center py-10"><AppSpinner /></div>
      <div v-else class="overflow-hidden rounded-lg border border-line">
        <label class="flex items-center gap-3 border-b border-line bg-surface-muted px-3 py-2 text-sm">
          <input type="checkbox" class="size-4 accent-primary" :checked="allShownPicked" :disabled="!found.length" @change="toggleAll" />
          <span class="flex-1 font-medium text-ink">{{ t('staff_shifts.select_shown', { n: found.length }) }}</span>
          <span class="text-xs text-muted">{{ t('staff_shifts.selected', { n: picked.size }) }}</span>
        </label>
        <ul class="max-h-[45vh] divide-y divide-line overflow-y-auto">
          <li v-for="m in found.slice(0, shown)" :key="m.id">
            <label class="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-muted">
              <input type="checkbox" class="size-4 accent-primary" :checked="picked.has(m.id)" @change="toggle(m.id)" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm text-ink">{{ local(m) }}</span>
                <span class="block text-xs text-muted"
                  ><span class="font-mono">{{ m.code }}</span> ·
                  {{ local({ name_en: m.job_title_en ?? '', name_ar: m.job_title_ar }) }}</span
                >
              </span>
              <span
                class="shrink-0 rounded-full px-2 py-0.5 text-xs"
                :class="m.shift_id === shift?.id ? 'bg-success-soft text-success' : 'bg-surface-muted text-muted'"
                >{{ now(m) }}</span
              >
            </label>
          </li>
          <li v-if="!found.length" class="px-3 py-6 text-center text-sm text-muted">{{ t('common.no_results') }}</li>
          <li v-if="found.length > shown">
            <button type="button" class="h-10 w-full text-sm text-primary hover:bg-surface-muted" @click="shown += PAGE">
              {{ t('pos.booking.show_more', { n: found.length - shown }) }}
            </button>
          </li>
        </ul>
      </div>
      <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="saving" :disabled="!picked.size" @click="save">{{
        t('staff_shifts.assign_n', { n: picked.size })
      }}</AppButton>
    </template>
  </AppDialog>
</template>
