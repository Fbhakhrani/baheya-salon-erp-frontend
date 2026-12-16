<script setup lang="ts">
import { CalendarClock, Clock3, Store } from 'lucide-vue-next'
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import WeeklyHoursEditor from '@/components/hours/WeeklyHoursEditor.vue'
import DaysOffPicker from '@/modules/staff/components/DaysOffPicker.vue'
import ShiftSelect from '@/modules/staff/components/ShiftSelect.vue'
import { DAYS, shiftMinutes, shiftWeek } from '@/modules/staff/shifts'
import type { DayKey, ScheduleMode, StaffShift, WeeklyHours } from '@/types/api'

/**
 * How a staff member's working hours are set:
 *  - the branch opening hours;
 *  - a shift, with their weekly days off;
 *  - their own hours, set for each day.
 * Bookings and free times follow the result.
 */
const mode = defineModel<ScheduleMode>('mode', { required: true })
const shiftId = defineModel<string | null>('shiftId', { required: true })
const daysOff = defineModel<DayKey[]>('daysOff', { required: true })
const hours = defineModel<WeeklyHours | null>('hours', { required: true })

const props = defineProps<{
  shifts: StaffShift[]
  branchHours?: WeeklyHours | null
  disabled?: boolean
  errors?: Record<string, string>
}>()

const { t } = useI18n()
const group = useId()

const options = computed(() => [
  { value: 'branch' as const, icon: Store, title: t('staff_schedule.branch'), hint: t('staff_schedule.branch_hint') },
  { value: 'shift' as const, icon: CalendarClock, title: t('staff_schedule.shift'), hint: t('staff_schedule.shift_hint') },
  { value: 'manual' as const, icon: Clock3, title: t('staff_schedule.manual'), hint: t('staff_schedule.manual_hint') },
])

function choose(value: ScheduleMode): void {
  if (props.disabled || value === mode.value) return
  // Own hours start from what applies now, so only the differences need entering.
  if (value === 'manual') hours.value = structuredClone(week.value ?? defaultHours())
  mode.value = value
}

function defaultHours(): WeeklyHours {
  return Object.fromEntries(DAYS.map((d) => [d, { open: '10:00', close: '22:00' }]))
}

const shift = computed(() => props.shifts.find((s) => s.id === shiftId.value) ?? null)

/** The week as it will be, for the summary. */
const week = computed<WeeklyHours | null>(() => {
  if (mode.value === 'shift') return shift.value ? shiftWeek(shift.value, daysOff.value) : null
  if (mode.value === 'manual') return hours.value
  return props.branchHours ?? null
})

const weeklyMinutes = computed(() => {
  if (mode.value === 'shift' && shift.value) return shiftMinutes(shift.value) * (7 - daysOff.value.length)
  return DAYS.reduce((sum, d) => {
    const h = week.value?.[d]
    if (!h) return sum
    const [oh, om] = h.open.split(':').map(Number)
    const [ch, cm] = h.close.split(':').map(Number)
    const span = ch! * 60 + cm! - (oh! * 60 + om!)
    return sum + (span <= 0 ? span + 24 * 60 : span)
  }, 0)
})
const workingDays = computed(() => DAYS.filter((d) => week.value?.[d]).length)

const dayText = (d: DayKey) => {
  const h = week.value?.[d]
  if (!h) return t('hours.off')
  if (h.open === h.close) return t('staff_shifts.all_day')
  return `${h.open} – ${h.close}`
}
const hoursError = computed(() => Object.entries(props.errors ?? {}).find(([key]) => key.startsWith('working_hours'))?.[1])
</script>

<template>
  <div class="space-y-4">
    <!-- How the hours are set -->
    <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" :aria-label="t('staff.working_hours')">
      <label
        v-for="o in options"
        :key="o.value"
        class="flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors"
        :class="[
          mode === o.value ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong',
          disabled ? 'cursor-not-allowed opacity-70' : '',
        ]"
      >
        <input type="radio" :name="group" class="sr-only" :checked="mode === o.value" :disabled="disabled" @change="choose(o.value)" />
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg"
          :class="mode === o.value ? 'bg-primary text-white' : 'bg-surface-muted text-ink-soft'"
        >
          <component :is="o.icon" class="size-4.5" />
        </span>
        <span class="min-w-0">
          <span class="block text-sm font-medium text-ink">{{ o.title }}</span>
          <span class="block text-xs text-muted">{{ o.hint }}</span>
        </span>
      </label>
    </div>

    <!-- A shift with days off -->
    <div v-if="mode === 'shift'" class="grid gap-4 md:grid-cols-2">
      <div>
        <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('staff_shifts.shift') }}</span>
        <ShiftSelect v-model="shiftId" :shifts="shifts" :disabled="disabled" :error="errors?.shift_id" />
        <p v-if="!shifts.length" class="mt-1.5 text-xs text-muted">{{ t('staff_schedule.no_shifts') }}</p>
      </div>
      <div>
        <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('staff_shifts.days_off') }}</span>
        <DaysOffPicker v-model="daysOff" :disabled="disabled" />
        <p v-if="errors?.days_off" class="mt-1 text-xs text-danger" role="alert">{{ errors.days_off }}</p>
      </div>
    </div>

    <!-- Own hours for each day -->
    <WeeklyHoursEditor v-else-if="mode === 'manual'" v-model="hours" :disabled="disabled" :error="hoursError" />

    <!-- The week that results -->
    <div v-if="mode !== 'manual'" class="rounded-lg border border-line">
      <div class="flex items-center justify-between gap-3 border-b border-line px-3 py-2 text-xs text-muted">
        <span>{{ mode === 'branch' ? t('staff_schedule.branch_week') : t('staff_schedule.this_week') }}</span>
        <span v-if="week">{{ t('staff_schedule.summary', { days: workingDays, hours: Math.round((weeklyMinutes / 60) * 10) / 10 }) }}</span>
      </div>
      <ul v-if="week" class="grid grid-cols-2 gap-px bg-line sm:grid-cols-4 lg:grid-cols-7">
        <li v-for="d in DAYS" :key="d" class="bg-surface px-3 py-2">
          <span class="block text-xs text-muted">{{ t(`hours.days.${d}`) }}</span>
          <span class="block text-sm" :class="week[d] ? 'text-ink' : 'text-danger'" dir="ltr">{{ dayText(d) }}</span>
        </li>
      </ul>
      <p v-else class="px-3 py-3 text-sm text-muted">
        {{ mode === 'shift' ? t('staff_schedule.pick_shift') : t('staff_schedule.branch_unknown') }}
      </p>
    </div>
  </div>
</template>
