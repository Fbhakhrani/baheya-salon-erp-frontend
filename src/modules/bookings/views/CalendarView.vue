<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { CalendarPlus, ChevronLeft, ChevronRight, Coffee, Footprints } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useSession } from '@/modules/auth/session'
import { bookingsApi } from '@/modules/bookings/api'
import AppointmentDialog from '@/modules/bookings/components/AppointmentDialog.vue'
import AppointmentPanel from '@/modules/bookings/components/AppointmentPanel.vue'
import CalendarDayGrid from '@/modules/bookings/components/CalendarDayGrid.vue'
import BookingTabs from '@/modules/bookings/components/BookingTabs.vue'
import CalendarMonth from '@/modules/bookings/components/CalendarMonth.vue'
import CalendarWeek from '@/modules/bookings/components/CalendarWeek.vue'
import StaffFilter from '@/modules/bookings/components/StaffFilter.vue'
import TimeOffDialog from '@/modules/bookings/components/TimeOffDialog.vue'
import {
  addDays,
  addMonths,
  businessToday,
  dayTitle,
  hijriTitle,
  monthBounds,
  monthTitle,
  rangeTitle,
  weekStart,
} from '@/modules/bookings/time'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import type { Appointment, CalendarDay, CalendarRange, TimeOff } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

/**
 * The calendar by day, week or month. The day: one column per staff member, their working
 * hours, bookings and breaks; click an empty time to book, a visit to see it, drag to move it.
 * The week and month: each day's bookings, for the branch or one staff member.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const { branches, branchId, branch, load: loadBranches, choose } = useBookingBranch()

const day = ref<CalendarDay | null>(null)
const range = ref<CalendarRange | null>(null)
const loading = ref(false)
const date = ref('')
type View = 'day' | 'week' | 'month'
const view = ref<View>(['week', 'month'].includes(String(route.query.view)) ? (route.query.view as View) : 'day')
const staffId = ref<string | null>(typeof route.query.staff === 'string' ? route.query.staff : null)
/** Who works at the branch, to show one of them only. */
const staffList = computed(() => (view.value === 'day' ? (day.value?.staff ?? []) : (range.value?.staff ?? [])))
/** The days the week or month shows: whole weeks from Sunday. */
const bounds = computed<[string, string]>(() => {
  if (view.value === 'week') return [weekStart(date.value), addDays(weekStart(date.value), 6)]
  const [first, last] = monthBounds(date.value)
  return [weekStart(first), addDays(weekStart(last), 6)]
})
const showCancelled = ref(false)
const selectedId = ref<string | null>(null)
const dialog = ref<{ open: boolean; walkIn: boolean; appointment: Appointment | null; start: string | null; staffId: string | null }>({
  open: false,
  walkIn: false,
  appointment: null,
  start: null,
  staffId: null,
})
const timeOffDialog = ref<{ open: boolean; existing: TimeOff | null; staffId: string | null; start: string | null }>({
  open: false,
  existing: null,
  staffId: null,
  start: null,
})

const canManage = computed(() => session.can('bookings.manage'))
const timezone = computed(() => day.value?.timezone ?? branch.value?.timezone ?? 'Asia/Riyadh')
const today = computed(() => businessToday(timezone.value))
const local = useLocalName()

const grid = useTemplateRef<InstanceType<typeof CalendarDayGrid>>('grid')
let scrolledFor = ''

async function load(): Promise<void> {
  if (!branchId.value || !date.value) return
  loading.value = true
  if (view.value !== 'day') {
    scrolledFor = '' // the day grid is built again when it comes back

    try {
      range.value = await bookingsApi.range({
        branch_id: branchId.value,
        from: bounds.value[0],
        to: bounds.value[1],
        staff_member_id: staffId.value,
        cancelled: showCancelled.value,
        per_day: view.value === 'week' ? 200 : 3,
      })
    } finally {
      loading.value = false
    }
    return
  }
  try {
    day.value = await bookingsApi.calendar(branchId.value, date.value, showCancelled.value)
  } finally {
    loading.value = false
  }
  // On opening a day, bring the current time (today) or the first visit into view.
  const key = `${branchId.value}|${date.value}`
  if (scrolledFor !== key) {
    scrolledFor = key
    await nextTick()
    await grid.value?.scrollToStart()
  }
}

onMounted(async () => {
  await loadBranches()
  const queryDate = typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : null
  date.value = queryDate ?? businessToday(branch.value?.timezone ?? 'Asia/Riyadh')
  await load()
})

watch([branchId, date, showCancelled, view, staffId], () => {
  void router.replace({
    query: { ...route.query, date: date.value, view: view.value === 'day' ? undefined : view.value, staff: staffId.value ?? undefined },
  })
  void load()
})

function shift(step: number): void {
  date.value =
    view.value === 'day' ? addDays(date.value, step) : view.value === 'week' ? addDays(date.value, step * 7) : addMonths(date.value, step)
}
function openDay(d: string): void {
  date.value = d
  view.value = 'day'
}
const title = computed(() => {
  if (!date.value) return ''
  if (view.value === 'week') return rangeTitle(bounds.value[0], bounds.value[1], locale.value)
  if (view.value === 'month') return monthTitle(date.value, locale.value)
  return dayTitle(date.value, locale.value)
})
/** The day calendar of one staff member, when one is chosen. */
const dayStaff = computed(() => (day.value?.staff ?? []).filter((m) => !staffId.value || m.id === staffId.value))

// Keep the day fresh while it is on screen.
const visibility = useDocumentVisibility()
useIntervalFn(() => {
  if (visibility.value === 'visible' && !dialog.value.open && !grid.value?.dragging) void load()
}, 60_000)

// ---------- Interaction ----------

function book(staffId: string, start: string): void {
  dialog.value = { open: true, walkIn: false, appointment: null, start, staffId }
}

function newBooking(): void {
  dialog.value = { open: true, walkIn: false, appointment: null, start: null, staffId: null }
}

function newWalkIn(): void {
  dialog.value = { open: true, walkIn: true, appointment: null, start: null, staffId: null }
}

function edit(appointment: Appointment): void {
  selectedId.value = null
  dialog.value = { open: true, walkIn: false, appointment, start: null, staffId: null }
}

function onSaved(appointment: Appointment): void {
  void load()
  if (appointment.status !== 'waiting' && appointment.date !== date.value) date.value = appointment.date
}

function openTimeOff(existing: TimeOff | null = null): void {
  if (!canManage.value) return
  timeOffDialog.value = { open: true, existing, staffId: null, start: null }
}

const counts = computed(() => {
  if (view.value !== 'day') {
    const days = (range.value?.days ?? []).filter((d) => view.value === 'week' || d.date.slice(0, 7) === date.value.slice(0, 7))
    return { visits: days.reduce((n, d) => n + d.visits, 0), services: days.reduce((n, d) => n + d.services, 0) }
  }
  const list = (day.value?.appointments ?? []).filter(
    (a) => !['cancelled', 'no_show'].includes(a.status) && (!staffId.value || (a.lines ?? []).some((l) => l.staff?.id === staffId.value)),
  )
  return { visits: list.length, services: list.reduce((n, a) => n + (a.lines?.length ?? 0), 0) }
})
</script>

<template>
  <div>
    <PageHeader :title="t('nav.bookings')">
      <template #actions>
        <template v-if="canManage">
          <AppButton :icon="Coffee" @click="openTimeOff()">{{ t('bookings.add_time_off') }}</AppButton>
          <AppButton :icon="Footprints" @click="newWalkIn">{{ t('bookings.walk_in') }}</AppButton>
          <AppButton variant="primary" :icon="CalendarPlus" @click="newBooking">{{ t('bookings.new_booking') }}</AppButton>
        </template>
      </template>
    </PageHeader>
    <BookingTabs />

    <!-- Toolbar -->
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <select
        v-if="branches.length > 1"
        :value="branchId"
        class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
        :aria-label="t('bookings.branch')"
        @change="choose(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="b in branches" :key="b.id" :value="b.id">{{ local({ name_en: b.name_en, name_ar: b.name_ar }) }}</option>
      </select>
      <div class="flex items-center rounded-lg border border-line bg-surface">
        <button
          type="button"
          class="grid size-10 place-items-center text-muted hover:text-ink"
          :aria-label="t(`bookings.previous_${view}`)"
          @click="shift(-1)"
        >
          <ChevronLeft class="size-4 rtl:rotate-180" />
        </button>
        <button
          type="button"
          class="h-10 border-x border-line px-3 text-sm font-medium"
          :class="date === today ? 'text-primary' : 'text-ink'"
          @click="date = today"
        >
          {{ t('bookings.today') }}
        </button>
        <button
          type="button"
          class="grid size-10 place-items-center text-muted hover:text-ink"
          :aria-label="t(`bookings.next_${view}`)"
          @click="shift(1)"
        >
          <ChevronRight class="size-4 rtl:rotate-180" />
        </button>
      </div>
      <input
        v-model="date"
        type="date"
        class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
        :aria-label="t('bookings.date')"
      />
      <div class="inline-flex rounded-lg border border-line bg-surface p-0.5" role="radiogroup" :aria-label="t('bookings.view')">
        <button
          v-for="v in ['day', 'week', 'month'] as const"
          :key="v"
          type="button"
          role="radio"
          :aria-checked="view === v"
          class="rounded-md px-3 py-1.5 text-sm"
          :class="view === v ? 'bg-primary font-medium text-white' : 'text-ink-soft hover:text-ink'"
          @click="view = v"
        >
          {{ t(`bookings.views.${v}`) }}
        </button>
      </div>
      <StaffFilter v-model="staffId" :staff="staffList" />
      <div class="min-w-0">
        <p class="text-sm font-semibold text-ink">{{ title }}</p>
        <p v-if="view === 'day'" class="text-xs text-muted">{{ date ? hijriTitle(date, locale) : '' }}</p>
      </div>
      <div class="ms-auto flex items-center gap-4 text-sm text-muted">
        <span v-if="view === 'day' ? day : range">{{ t('bookings.visit_count', { count: counts.visits }, counts.visits) }}</span>
        <label class="inline-flex cursor-pointer items-center gap-2">
          <input v-model="showCancelled" type="checkbox" class="size-4 accent-primary" /> {{ t('bookings.show_cancelled') }}
        </label>
      </div>
    </div>

    <AppCard v-if="view !== 'day'" :padded="false" :class="loading ? 'opacity-80' : ''">
      <CalendarWeek
        v-if="view === 'week' && range"
        :range="range"
        :today="today"
        :timezone="timezone"
        @open="(id) => (selectedId = id)"
        @day="openDay"
      />
      <CalendarMonth
        v-else-if="view === 'month' && range"
        :range="range"
        :month="date"
        :today="today"
        :timezone="timezone"
        @open="(id) => (selectedId = id)"
        @day="openDay"
      />
      <div v-else class="p-8 text-center text-sm text-muted">…</div>
    </AppCard>
    <AppCard v-else :padded="false">
      <div v-if="day && !dayStaff.length" class="p-8 text-center text-sm text-muted">
        {{ staffId ? t('bookings.not_at_branch') : t('bookings.no_staff') }}
      </div>
      <CalendarDayGrid
        v-else-if="day"
        ref="grid"
        :day="day"
        :staff="dayStaff"
        :date="date"
        :today="today"
        :timezone="timezone"
        :can-manage="canManage"
        :loading="loading"
        @book="book"
        @open="(id) => (selectedId = id)"
        @time-off="openTimeOff"
        @moved="load"
      />
      <div v-else class="p-8 text-center text-sm text-muted">…</div>
    </AppCard>

    <AppointmentPanel :appointment-id="selectedId" :timezone="timezone" @close="selectedId = null" @changed="load" @edit="edit" />
    <AppointmentDialog
      v-if="branchId"
      v-model:open="dialog.open"
      :branch-id="branchId"
      :timezone="timezone"
      :walk-in="dialog.walkIn"
      :appointment="dialog.appointment"
      :date="date"
      :start="dialog.start"
      :staff-id="dialog.staffId"
      @saved="onSaved"
    />
    <TimeOffDialog
      v-if="branchId && day"
      v-model:open="timeOffDialog.open"
      :branch-id="branchId"
      :timezone="timezone"
      :date="date"
      :staff="day.staff"
      :existing="timeOffDialog.existing"
      :staff-id="timeOffDialog.staffId"
      :start="timeOffDialog.start"
      @saved="load"
    />
  </div>
</template>
