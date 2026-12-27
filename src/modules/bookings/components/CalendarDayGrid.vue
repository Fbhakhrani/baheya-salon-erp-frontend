<script setup lang="ts">
import { Check, Coffee, Heart, UserCheck } from 'lucide-vue-next'
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import { useLocalName } from '@/composables/useLocalName'
import { useToast } from '@/composables/useToast'
import { bookingsApi } from '@/modules/bookings/api'
import { clock, minutesBetween } from '@/modules/bookings/time'
import type { Appointment, AppointmentLine, CalendarDay, TimeOff } from '@/types/api'

/**
 * One day of the calendar: a column per staff member with their working hours, bookings and
 * breaks. Click an empty time to book, a visit to see it, a break to change it; drag a visit to
 * move it to another time or staff member.
 */
const props = defineProps<{
  day: CalendarDay
  /** The staff shown, one column each. */
  staff: CalendarDay['staff']
  date: string
  today: string
  timezone: string
  canManage: boolean
  loading: boolean
}>()
const emit = defineEmits<{
  book: [staffId: string, start: string]
  open: [appointmentId: string]
  timeOff: [block: TimeOff]
  moved: []
}>()

const { t, locale } = useI18n()
const toast = useToast()
const local = useLocalName()

/** Pixels per minute. */
const PPM = 1.6
const scroller = ref<HTMLElement | null>(null)
const dayStaff = computed(() => props.staff)

const windowStart = computed(() => props.day.window.starts_at)
const totalMinutes = computed(() => minutesBetween(props.day.window.starts_at, props.day.window.ends_at))
const offset = (iso: string) => minutesBetween(windowStart.value, iso)

const hours = computed(() => {
  const marks: { top: number; label: string }[] = []
  for (let m = 0; m < totalMinutes.value; m += 60) {
    marks.push({ top: m * PPM, label: clock(new Date(new Date(windowStart.value).getTime() + m * 60_000), props.timezone) })
  }
  return marks
})

export interface Block {
  appointment: Appointment
  line: AppointmentLine
  top: number
  height: number
}

const blocksByStaff = computed(() => {
  const map = new Map<string, Block[]>()
  for (const appointment of props.day.appointments) {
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
  for (const block of props.day.time_off) {
    const list = map.get(block.staff_member_id) ?? []
    list.push({ ...block, top: offset(block.starts_at) * PPM, height: minutesBetween(block.starts_at, block.ends_at) * PPM })
    map.set(block.staff_member_id, list)
  }
  return map
})

type Span = { starts_at: string; ends_at: string }

/** Shaded parts of a column outside the staff member's hours (each span they work, e.g. a night shift and an evening). */
function offHours(member: { hours: Span | null; periods?: Span[] }): { top: number; height: number }[] {
  const full = totalMinutes.value * PPM
  const spans = member.periods ?? (member.hours ? [member.hours] : [])
  const parts: { top: number; height: number }[] = []
  let from = 0
  for (const span of spans) {
    const start = Math.min(full, Math.max(0, offset(span.starts_at) * PPM))
    const end = Math.min(full, Math.max(0, offset(span.ends_at) * PPM))
    if (start > from) parts.push({ top: from, height: start - from })
    from = Math.max(from, end)
  }
  if (from < full) parts.push({ top: from, height: full - from })
  return parts.filter((part) => part.height > 0)
}

/** "00:00–07:00, 22:00–07:00": the spans as worked, a night shift showing its real end. */
function hoursText(member: { hours: Span | null; periods?: Span[] }, timezone: string): string {
  const spans = member.periods ?? (member.hours ? [member.hours] : [])
  return spans.map((s) => `${clock(s.starts_at, timezone)}–${clock(s.ends_at, timezone)}`).join(', ')
}

const nowTop = computed(() => {
  if (props.date !== props.today) return null
  const minutes = minutesBetween(windowStart.value, new Date())
  return minutes >= 0 && minutes <= totalMinutes.value ? minutes * PPM : null
})

const isPast = (iso: string) => new Date(iso).getTime() < Date.now()

function timeAt(event: MouseEvent | DragEvent, column: HTMLElement, grabMinutes = 0): string {
  const rect = column.getBoundingClientRect()
  const step = props.day.slot_minutes ?? 15
  const minutes = Math.max(0, Math.round(((event.clientY - rect.top) / PPM - grabMinutes) / step) * step)
  return clock(new Date(new Date(windowStart.value).getTime() + minutes * 60_000), props.timezone)
}

function onColumnClick(event: MouseEvent, staffId: string): void {
  if (!props.canManage) return
  emit('book', staffId, timeAt(event, event.currentTarget as HTMLElement))
}

// Drag and drop: move a visit to another time or staff member.
const dragging = ref<{ appointment: Appointment; line: AppointmentLine; grabMinutes: number } | null>(null)
const dropTarget = ref<string | null>(null)

const canDrag = (a: Appointment) => props.canManage && ['booked', 'confirmed', 'arrived'].includes(a.status)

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
  if (!moving) return
  const start = timeAt(event, event.currentTarget as HTMLElement, moving.grabMinutes)
  if (start === clock(moving.line.starts_at, props.timezone) && staffId === moving.line.staff?.id) return
  try {
    await bookingsApi.move(moving.appointment.id, { line_id: moving.line.id, date: props.date, start, staff_member_id: staffId })
    toast.success(t('bookings.moved', { time: start }))
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
  }
  emit('moved')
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

/** Brings the current time (today) or the first visit into view. */
async function scrollToStart(): Promise<void> {
  await nextTick()
  const first = props.day.appointments[0]?.starts_at
  const target = nowTop.value ?? (first ? offset(first) * PPM : 0)
  scroller.value?.scrollTo({ top: Math.max(0, target - 90) })
}

defineExpose({ scrollToStart, dragging })
</script>

<template>
  <div ref="scroller" class="relative max-h-[calc(100vh-15rem)] overflow-auto" :class="loading ? 'opacity-80' : ''">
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
            <template v-if="member.hours">{{ hoursText(member, timezone) }}</template>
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
          v-for="(part, i) in offHours(member)"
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
          @click="emit('timeOff', block)"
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
          @click="emit('open', block.appointment.id)"
          @dragstart="onDragStart($event, block)"
          @dragend="dragging = null"
        >
          <span class="flex min-w-0 items-center gap-1 text-[11px] text-muted">
            <span dir="ltr">{{ clock(block.line.starts_at, timezone) }}</span>
            <Heart v-if="block.line.staff_requested" class="size-3 fill-brand text-brand" />
            <UserCheck v-if="block.appointment.status === 'arrived'" class="size-3 text-brand" />
            <Check v-if="block.appointment.status === 'completed'" class="size-3 text-success" />
            <span v-if="block.appointment.status === 'confirmed' && !isPast(block.line.starts_at)" class="size-1.5 rounded-full bg-info" />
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
</template>
