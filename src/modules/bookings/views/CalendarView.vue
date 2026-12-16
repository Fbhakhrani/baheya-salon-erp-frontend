<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Coffee, Footprints, Heart, UserCheck } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { bookingsApi } from '@/modules/bookings/api'
import AppointmentDialog from '@/modules/bookings/components/AppointmentDialog.vue'
import AppointmentPanel from '@/modules/bookings/components/AppointmentPanel.vue'
import BookingTabs from '@/modules/bookings/components/BookingTabs.vue'
import CalendarMonth from '@/modules/bookings/components/CalendarMonth.vue'
import CalendarWeek from '@/modules/bookings/components/CalendarWeek.vue'
import StaffFilter from '@/modules/bookings/components/StaffFilter.vue'
import TimeOffDialog from '@/modules/bookings/components/TimeOffDialog.vue'
import {
  addDays,
  addMonths,
  businessToday,
  clock,
  dayTitle,
  hijriTitle,
  minutesBetween,
  monthBounds,
  monthTitle,
  rangeTitle,
  weekStart,
} from '@/modules/bookings/time'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import type { Appointment, AppointmentLine, CalendarDay, CalendarRange, TimeOff } from '@/types/api'

/**
 * The calendar by day, week or month. The day: one column per staff member, their working
 * hours, bookings and breaks; click an empty time to book, a visit to see it, drag to move it.
 * The week and month: each day's bookings, for the branch or one staff member.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const toast = useToast()
const { branches, branchId, branch, load: loadBranches, choose } = useBookingBranch()

/** Pixels per minute: 15 minutes = 24 px. */
const PPM = 1.6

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
const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en

const scroller = ref<HTMLElement | null>(null)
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
    const first = day.value.appointments[0]?.starts_at
    const target = nowTop.value ?? (first ? offset(first) * PPM : 0)
    scroller.value?.scrollTo({ top: Math.max(0, target - 90) })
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
  if (visibility.value === 'visible' && !dialog.value.open && !dragging.value) void load()
}, 60_000)

// ---------- Layout ----------

const windowStart = computed(() => day.value?.window.starts_at ?? '')
const totalMinutes = computed(() => (day.value ? minutesBetween(day.value.window.starts_at, day.value.window.ends_at) : 0))
const offset = (iso: string) => minutesBetween(windowStart.value, iso)

const hours = computed(() => {
  const marks: { top: number; label: string }[] = []
  if (!day.value) return marks
  for (let m = 0; m < totalMinutes.value; m += 60) {
    marks.push({ top: m * PPM, label: clock(new Date(new Date(windowStart.value).getTime() + m * 60_000), timezone.value) })
  }
  return marks
})

interface Block {
  appointment: Appointment
  line: AppointmentLine
  top: number
  height: number
}

const blocksByStaff = computed(() => {
  const map = new Map<string, Block[]>()
  for (const appointment of day.value?.appointments ?? []) {
    for (const line of appointment.lines ?? []) {
      if (!line.staff) continue
      const list = map.get(line.staff.id) ?? []
      list.push({ appointment, line, top: offset(line.starts_at) * PPM, height: Math.max(line.duration_minutes * PPM, 22) })
      map.set(line.staff.id, list)
    }
  }
  return map
})

const timeOffByStaff = computed(() => {
  const map = new Map<string, (TimeOff & { top: number; height: number })[]>()
  for (const block of day.value?.time_off ?? []) {
    const list = map.get(block.staff_member_id) ?? []
    list.push({ ...block, top: offset(block.starts_at) * PPM, height: minutesBetween(block.starts_at, block.ends_at) * PPM })
    map.set(block.staff_member_id, list)
  }
  return map
})

/** Shaded parts of a column outside the staff member's hours. */
function offHours(hours: { starts_at: string; ends_at: string } | null): { top: number; height: number }[] {
  const full = totalMinutes.value * PPM
  if (!hours) return [{ top: 0, height: full }]
  const start = Math.max(0, offset(hours.starts_at) * PPM)
  const end = Math.min(full, offset(hours.ends_at) * PPM)
  return [
    { top: 0, height: start },
    { top: end, height: Math.max(0, full - end) },
  ].filter((part) => part.height > 0)
}

const nowTop = computed(() => {
  if (!day.value || date.value !== today.value) return null
  const minutes = minutesBetween(windowStart.value, new Date())
  return minutes >= 0 && minutes <= totalMinutes.value ? minutes * PPM : null
})

const isPast = (iso: string) => new Date(iso).getTime() < Date.now()

// ---------- Interaction ----------

function timeAt(event: MouseEvent | DragEvent, column: HTMLElement, grabMinutes = 0): string {
  const rect = column.getBoundingClientRect()
  const step = day.value?.slot_minutes ?? 15
  const minutes = Math.max(0, Math.round(((event.clientY - rect.top) / PPM - grabMinutes) / step) * step)
  return clock(new Date(new Date(windowStart.value).getTime() + minutes * 60_000), timezone.value)
}

function onColumnClick(event: MouseEvent, staffId: string): void {
  if (!canManage.value) return
  const start = timeAt(event, event.currentTarget as HTMLElement)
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

// Drag and drop: move a visit to another time or staff member.
const dragging = ref<{ appointment: Appointment; line: AppointmentLine; grabMinutes: number } | null>(null)
const dropTarget = ref<string | null>(null)

const canDrag = (a: Appointment) => canManage.value && ['booked', 'confirmed', 'arrived'].includes(a.status)

function onDragStart(event: DragEvent, block: Block): void {
  const target = event.currentTarget as HTMLElement
  dragging.value = {
    appointment: block.appointment,
    line: block.line,
    grabMinutes: (event.clientY - target.getBoundingClientRect().top) / PPM,
  }
  event.dataTransfer?.setData('text/plain', block.line.id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

async function onDrop(event: DragEvent, staffId: string): Promise<void> {
  dropTarget.value = null
  const moving = dragging.value
  dragging.value = null
  if (!moving || !day.value) return
  const start = timeAt(event, event.currentTarget as HTMLElement, moving.grabMinutes)
  if (start === clock(moving.line.starts_at, timezone.value) && staffId === moving.line.staff?.id) return
  try {
    await bookingsApi.move(moving.appointment.id, { line_id: moving.line.id, date: date.value, start, staff_member_id: staffId })
    toast.success(t('bookings.moved', { time: start }))
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
  }
  await load()
}

function openTimeOff(existing: TimeOff | null = null): void {
  if (!canManage.value) return
  timeOffDialog.value = { open: true, existing, staffId: null, start: null }
}

const clientName = (a: Appointment) =>
  a.client ? (locale.value === 'ar' && a.client.full_name_ar) || a.client.full_name : a.guest_name || t('bookings.walk_in_guest')

/** Block colours from the staff member's colour. */
function blockStyle(block: Block): Record<string, string> {
  const colour = block.line.staff?.color ?? block.line.service.color ?? '#64748b'
  return {
    top: `${block.top}px`,
    height: `${block.height}px`,
    borderInlineStartColor: colour,
    background: `color-mix(in srgb, ${colour} 13%, var(--color-surface))`,
  }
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
      <div v-else-if="day" ref="scroller" class="relative max-h-[calc(100vh-15rem)] overflow-auto" :class="loading ? 'opacity-80' : ''">
        <div class="grid min-w-max" :style="{ gridTemplateColumns: `3.5rem repeat(${dayStaff.length}, minmax(9.5rem, 1fr))` }">
          <!-- Staff headers -->
          <div class="sticky start-0 top-0 z-30 border-b border-line bg-surface" />
          <div
            v-for="member in dayStaff"
            :key="`h-${member.id}`"
            class="sticky top-0 z-20 flex items-center gap-2 border-b border-s border-line bg-surface px-3 py-2.5"
          >
            <span
              class="grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
              :style="{ background: member.color ?? '#64748b' }"
            >
              {{ local(member).slice(0, 1) }}
            </span>
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-ink">{{ local(member) }}</p>
              <p class="truncate text-xs text-muted" dir="ltr">
                <template v-if="member.hours"
                  >{{ clock(member.hours.starts_at, timezone) }}–{{ clock(member.hours.ends_at, timezone) }}</template
                >
                <span v-else-if="member.on_leave != null" class="font-medium text-warning">{{ t('bookings.on_leave') }}</span>
                <template v-else>{{ t('bookings.day_off') }}</template>
              </p>
            </div>
          </div>

          <!-- Time gutter -->
          <div class="sticky start-0 z-10 bg-surface" :style="{ height: `${totalMinutes * PPM}px` }">
            <span
              v-for="mark in hours"
              :key="mark.top"
              class="absolute end-2 -translate-y-2 text-[11px] text-subtle"
              :style="{ top: `${mark.top}px` }"
              dir="ltr"
            >
              {{ mark.label }}
            </span>
          </div>

          <!-- Staff columns -->
          <div
            v-for="member in dayStaff"
            :key="member.id"
            class="relative border-s border-line"
            :class="[canManage ? 'cursor-copy' : '', dropTarget === member.id ? 'bg-primary/5' : '']"
            :style="{
              height: `${totalMinutes * PPM}px`,
              backgroundImage: `repeating-linear-gradient(to bottom, var(--color-line) 0 1px, transparent 1px ${60 * PPM}px), repeating-linear-gradient(to bottom, color-mix(in srgb, var(--color-line) 45%, transparent) 0 1px, transparent 1px ${15 * PPM}px)`,
            }"
            data-testid="staff-column"
            @click.self="onColumnClick($event, member.id)"
            @dragover.prevent="dropTarget = member.id"
            @dragleave="dropTarget = dropTarget === member.id ? null : dropTarget"
            @drop.prevent="onDrop($event, member.id)"
          >
            <div
              v-for="(part, i) in offHours(member.hours)"
              :key="`off-${i}`"
              class="pointer-events-none absolute inset-x-0 bg-surface-muted/70"
              :style="{
                top: `${part.top}px`,
                height: `${part.height}px`,
                backgroundImage:
                  'repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--color-line) 60%, transparent) 6px 7px)',
              }"
            />

            <button
              v-for="block in timeOffByStaff.get(member.id) ?? []"
              :key="block.id"
              type="button"
              class="absolute inset-x-1 flex items-start gap-1 overflow-hidden rounded-md border border-dashed border-line-strong bg-surface-muted px-2 py-1 text-start text-xs text-muted"
              :style="{ top: `${block.top}px`, height: `${block.height}px` }"
              @click="openTimeOff(block)"
            >
              <Coffee class="mt-px size-3 shrink-0" /> <span class="truncate">{{ block.reason || t('bookings.time_off') }}</span>
            </button>

            <button
              v-for="block in blocksByStaff.get(member.id) ?? []"
              :key="block.line.id"
              type="button"
              :draggable="canDrag(block.appointment)"
              class="absolute inset-x-1 z-[1] flex flex-col overflow-hidden rounded-md border-s-[3px] px-2 py-1 text-start text-xs shadow-sm transition hover:z-10 hover:shadow-md focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              :class="{
                'opacity-60': ['completed', 'no_show'].includes(block.appointment.status),
                'line-through opacity-50': block.appointment.status === 'cancelled',
                'ring-2 ring-warning': block.appointment.status === 'in_service',
                'cursor-grab': canDrag(block.appointment),
              }"
              :style="blockStyle(block)"
              :data-code="block.appointment.code"
              @click="selectedId = block.appointment.id"
              @dragstart="onDragStart($event, block)"
              @dragend="dragging = null"
            >
              <span class="flex min-w-0 items-center gap-1 text-[11px] text-muted">
                <span dir="ltr">{{ clock(block.line.starts_at, timezone) }}</span>
                <Heart v-if="block.line.staff_requested" class="size-3 fill-brand text-brand" />
                <UserCheck v-if="block.appointment.status === 'arrived'" class="size-3 text-brand" />
                <Check v-if="block.appointment.status === 'completed'" class="size-3 text-success" />
                <span
                  v-if="block.appointment.status === 'confirmed' && !isPast(block.line.starts_at)"
                  class="size-1.5 rounded-full bg-info"
                />
              </span>
              <span class="truncate font-semibold text-ink">{{ clientName(block.appointment) }}</span>
              <span v-if="block.height > 44" class="truncate text-ink-soft">{{ local(block.line.service) }}</span>
            </button>

            <div
              v-if="nowTop !== null"
              class="pointer-events-none absolute inset-x-0 z-[2] border-t-2 border-danger"
              :style="{ top: `${nowTop}px` }"
            />
          </div>
        </div>
      </div>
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
