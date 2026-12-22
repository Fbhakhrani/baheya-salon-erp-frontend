<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn, useLocalStorage } from '@vueuse/core'
import { AlertTriangle, CalendarPlus, ChevronDown, Footprints, Heart, Search } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useSettings } from '@/modules/settings/store'
import { bookingsApi } from '@/modules/bookings/api'
import AppointmentDialog from '@/modules/bookings/components/AppointmentDialog.vue'
import AppointmentPanel from '@/modules/bookings/components/AppointmentPanel.vue'
import BookingTabs from '@/modules/bookings/components/BookingTabs.vue'
import { statusTone } from '@/modules/bookings/status'
import { clock, duration, minutesBetween } from '@/modules/bookings/time'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import type { Appointment, AppointmentStatus, QueueBoard, VisitKind } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

/**
 * The front desk's live board for today: who is waiting, who is being served, who is due
 * next and who is free. Refreshes on its own every 30 seconds.
 */
const props = withDefaults(defineProps<{ kind?: VisitKind }>(), { kind: 'booking' })
const walkIns = computed(() => props.kind === 'walk_in')
/** Only this menu's visits: walk-ins under Walk-ins, booked appointments under Bookings. */
const mine = (list: Appointment[] | undefined) => (list ?? []).filter((a) => (a.source === 'walk_in') === walkIns.value)

const { t, locale } = useI18n()
const session = useSession()
const toast = useToast()
const { branches, branchId, branch, load: loadBranches, choose } = useBookingBranch()
const now = ref(new Date())

const board = ref<QueueBoard | null>(null)
const selectedId = ref<string | null>(null)
const busyId = ref<string | null>(null)
const dialog = ref<{ open: boolean; walkIn: boolean; appointment: Appointment | null }>({ open: false, walkIn: true, appointment: null })

const timezone = computed(() => branch.value?.timezone ?? 'Asia/Riyadh')
const canManage = computed(() => session.can('bookings.manage'))

async function load(): Promise<void> {
  if (!branchId.value) return
  board.value = await bookingsApi.queue(branchId.value)
  now.value = new Date()
}

onMounted(async () => {
  await loadBranches()
  await load()
})
watch(branchId, () => void load())

const visibility = useDocumentVisibility()
useIntervalFn(() => {
  now.value = new Date()
  if (visibility.value === 'visible' && !dialog.value.open) void load()
}, 30_000)

const local = useLocalName()
const clientName = (a: Appointment) =>
  a.client ? (locale.value === 'ar' && a.client.full_name_ar) || a.client.full_name : a.guest_name || t('bookings.walk_in_guest')
const services = (a: Appointment) => (a.lines ?? []).map((l) => local(l.service)).join(' · ')
const staffNames = (a: Appointment) =>
  [...new Set((a.lines ?? []).map((l) => (l.staff ? local(l.staff) : null)).filter(Boolean))].join(', ') || t('bookings.any_staff')
const since = (iso: string | null) => (iso ? Math.max(0, minutesBetween(iso, now.value)) : 0)
const until = (iso: string) => minutesBetween(now.value, iso)

/** Bookings due in the next three hours, and late ones; the rest of the day is on the calendar. */
const soon = computed(() => mine(board.value?.expected).filter((a) => until(a.starts_at) <= 180))
const laterToday = computed(() => mine(board.value?.expected).length - soon.value.length)

// ---------- Staff now ----------

const staffOpen = useLocalStorage('queue.staff_open', false)
const staffFilter = ref<'free' | 'busy' | 'away' | 'all'>('free')
const staffQuery = ref('')
type QueueStaff = QueueBoard['staff'][number]
const kindOf = (m: QueueStaff) => (!m.busy_until ? 'free' : m.busy_with === 'leave' || m.busy_with === 'time_off' ? 'away' : 'busy')
const staffFilters = computed(() => {
  const list = board.value?.staff ?? []
  const n = (k: string) => list.filter((m) => kindOf(m) === k).length
  return [
    { key: 'free' as const, label: t('bookings.board.free'), n: n('free'), tone: 'border-success/40 bg-success-soft text-success' },
    { key: 'busy' as const, label: t('bookings.board.busy'), n: n('busy'), tone: 'border-line text-ink-soft' },
    { key: 'away' as const, label: t('bookings.board.away'), n: n('away'), tone: 'border-line text-muted' },
    { key: 'all' as const, label: t('bookings.board.everyone'), n: list.length, tone: 'border-line text-ink-soft' },
  ]
})
const shownStaff = computed(() => {
  const words = staffQuery.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return (board.value?.staff ?? [])
    .filter((m) => staffFilter.value === 'all' || kindOf(m) === staffFilter.value)
    .filter((m) => {
      const text = `${m.name_en} ${m.name_ar ?? ''} ${m.code ?? ''}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
    .sort((a, b) => (a.busy_until ?? '').localeCompare(b.busy_until ?? '') || local(a).localeCompare(local(b), locale.value))
})

// Walk-ins have no expected column: they come without a time.
const columns = computed(() =>
  [
    { key: 'waiting', title: t('bookings.board.waiting'), items: mine(board.value?.waiting) },
    { key: 'in_service', title: t('bookings.board.in_service'), items: mine(board.value?.in_service) },
    { key: 'expected', title: t('bookings.board.expected'), items: soon.value },
    { key: 'done', title: t('bookings.board.done'), items: mine(board.value?.done) },
  ].filter((c) => !(walkIns.value && c.key === 'expected')),
)

const settings = useSettings()
void settings.load()
const unpaid = (a: Appointment) => !a.invoice_id && settings.values?.pay_before_start !== false

/** The one obvious next step for a card. */
function quickStep(a: Appointment): AppointmentStatus | null {
  if (a.status === 'waiting' || a.status === 'arrived') return unpaid(a) ? null : 'in_service'
  if (a.status === 'in_service') return 'completed'
  if (a.status === 'booked' || a.status === 'confirmed') return 'arrived'
  return null
}

async function step(a: Appointment, status: AppointmentStatus): Promise<void> {
  busyId.value = a.id
  try {
    await bookingsApi.setStatus(a.id, status)
    toast.success(t(`bookings.done.${status}`))
    await load()
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
  } finally {
    busyId.value = null
  }
}

function edit(appointment: Appointment): void {
  selectedId.value = null
  dialog.value = { open: true, walkIn: appointment.source === 'walk_in', appointment }
}
</script>

<template>
  <div>
    <PageHeader :title="t(walkIns ? 'nav.walk_ins' : 'nav.bookings')">
      <template #actions>
        <select
          v-if="branches.length > 1"
          :value="branchId"
          class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
          :aria-label="t('bookings.branch')"
          @change="choose(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ local({ name_en: b.name_en, name_ar: b.name_ar }) }}</option>
        </select>
        <template v-if="canManage">
          <AppButton
            v-if="!walkIns"
            variant="primary"
            :icon="CalendarPlus"
            @click="dialog = { open: true, walkIn: false, appointment: null }"
            >{{ t('bookings.new_booking') }}</AppButton
          >
          <AppButton v-else variant="primary" :icon="Footprints" @click="dialog = { open: true, walkIn: true, appointment: null }">{{
            t('bookings.add_walk_in')
          }}</AppButton>
        </template>
      </template>
    </PageHeader>
    <BookingTabs :kind="kind" />

    <!-- Who is free: counts always; the names on demand, searchable, in a box of its own -->
    <section v-if="board" class="mb-5 rounded-(--radius-card) border border-line bg-surface" :aria-label="t('bookings.board.staff_now')">
      <div class="flex flex-wrap items-center gap-2 p-3">
        <button
          type="button"
          class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase hover:text-ink"
          :aria-expanded="staffOpen"
          aria-controls="staff-now-list"
          @click="staffOpen = !staffOpen"
        >
          <ChevronDown class="size-4 transition-transform" :class="staffOpen ? '' : '-rotate-90 rtl:rotate-90'" />
          {{ t('bookings.board.staff_now') }}
        </button>
        <div class="flex flex-wrap gap-1.5" role="radiogroup" :aria-label="t('bookings.board.show_staff')">
          <button
            v-for="f in staffFilters"
            :key="f.key"
            type="button"
            role="radio"
            :aria-checked="staffFilter === f.key"
            class="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
            :class="staffFilter === f.key ? 'border-primary bg-primary text-white' : f.tone"
            @click="((staffFilter = f.key), (staffOpen = true))"
          >
            {{ f.label }} <span class="font-semibold tabular-nums">{{ f.n }}</span>
          </button>
        </div>
        <div v-if="staffOpen" class="relative ms-auto w-full sm:w-64">
          <Search class="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            v-model="staffQuery"
            type="search"
            class="h-9 w-full rounded-lg border border-line bg-surface ps-8 pe-2 text-sm"
            :placeholder="t('bookings.board.find_staff')"
            :aria-label="t('bookings.board.find_staff')"
          />
        </div>
      </div>
      <div v-if="staffOpen" id="staff-now-list" class="border-t border-line p-3">
        <p v-if="!board.staff.length" class="text-sm text-muted">{{ t('bookings.board.no_one_working') }}</p>
        <p v-else-if="!shownStaff.length" class="text-sm text-muted">{{ t('common.no_results') }}</p>
        <ul class="flex max-h-36 flex-wrap gap-2 overflow-y-auto">
          <li
            v-for="member in shownStaff"
            :key="member.id"
            class="flex items-center gap-2 rounded-full border py-1 ps-1 pe-3 text-sm"
            :class="member.busy_until ? 'border-line bg-surface' : 'border-success/40 bg-success-soft'"
          >
            <span
              class="grid size-7 place-items-center rounded-full text-xs font-semibold text-white"
              :style="{ background: member.color ?? '#64748b' }"
              >{{ local(member).slice(0, 1) }}</span
            >
            <span class="font-medium text-ink">{{ local(member) }}</span>
            <span v-if="member.busy_until" class="text-xs text-muted" dir="auto">
              {{
                member.busy_with === 'leave'
                  ? t('bookings.on_leave')
                  : member.busy_with === 'time_off'
                    ? t('bookings.board.on_break_until', { time: clock(member.busy_until, timezone) })
                    : t('bookings.board.busy_until', { time: clock(member.busy_until, timezone) })
              }}
            </span>
            <span v-else-if="member.free_until" class="text-xs text-success">{{
              t('bookings.board.free_until', { time: clock(member.free_until, timezone) })
            }}</span>
          </li>
        </ul>
      </div>
    </section>

    <div class="grid gap-4 md:grid-cols-2" :class="walkIns ? 'xl:grid-cols-3' : 'xl:grid-cols-4'">
      <section
        v-for="column in columns"
        :key="column.key"
        class="flex min-h-48 flex-col rounded-(--radius-card) bg-surface-muted/60 p-3"
        :aria-label="column.title"
      >
        <h2 class="mb-3 flex items-center justify-between px-1 text-sm font-semibold text-ink">
          {{ column.title }} <span class="rounded-full bg-surface px-2 py-0.5 text-xs text-muted">{{ column.items.length }}</span>
        </h2>
        <p v-if="!column.items.length" class="px-1 text-sm text-subtle">{{ t(`bookings.board.empty_${column.key}`) }}</p>
        <ul class="flex flex-col gap-2">
          <li v-for="a in column.items" :key="a.id">
            <article
              class="cursor-pointer rounded-lg border border-line bg-surface p-3 shadow-sm hover:border-line-strong"
              @click="selectedId = a.id"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="flex min-w-0 items-center gap-2">
                  <span
                    v-if="a.queue_number"
                    class="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-white"
                    >{{ a.queue_number }}</span
                  >
                  <p class="truncate font-medium text-ink">{{ clientName(a) }}</p>
                </div>
                <span class="flex shrink-0 gap-1">
                  <AppBadge v-if="a.invoice_id && column.key !== 'done'" tone="success">{{ t('bookings.paid') }}</AppBadge>
                  <AppBadge v-if="a.status !== column.key && column.key !== 'done'" :tone="statusTone[a.status]">{{
                    t(`bookings.statuses.${a.status}`)
                  }}</AppBadge>
                </span>
              </div>
              <p class="mt-1 truncate text-sm text-ink-soft">{{ services(a) }}</p>
              <p class="mt-1 flex items-center gap-1 text-xs text-muted">
                {{ staffNames(a) }}
                <Heart v-if="a.lines?.some((l) => l.staff_requested)" class="size-3 fill-brand text-brand" />
              </p>
              <p v-if="a.client?.allergies" class="mt-1 flex items-center gap-1 text-xs text-danger">
                <AlertTriangle class="size-3" /> {{ a.client.allergies }}
              </p>

              <div class="mt-2 flex items-center justify-between gap-2 text-xs">
                <span class="text-muted" dir="auto">
                  <template v-if="column.key === 'waiting'">{{
                    t('bookings.board.waiting_for', { time: duration(since(a.arrived_at ?? a.created_at), t) })
                  }}</template>
                  <template v-else-if="column.key === 'in_service'">{{
                    t('bookings.board.ends_at', { time: clock(a.ends_at, timezone) })
                  }}</template>
                  <template v-else-if="column.key === 'expected'">
                    <span :class="until(a.starts_at) < 0 ? 'font-medium text-danger' : ''">
                      {{ clock(a.starts_at, timezone) }} ·
                      {{
                        until(a.starts_at) < 0
                          ? t('bookings.board.late', { time: duration(-until(a.starts_at), t) })
                          : t('bookings.board.in_minutes', { time: duration(until(a.starts_at), t) })
                      }}
                    </span>
                  </template>
                  <template v-else>{{ a.completed_at ? clock(a.completed_at, timezone) : '' }}</template>
                </span>
                <AppButton
                  v-if="['waiting', 'arrived'].includes(a.status) && unpaid(a) && session.can('sales.sell')"
                  size="sm"
                  variant="primary"
                  :to="{ name: 'pos', query: { appointment: a.id } }"
                  @click.stop
                >
                  {{ t('bookings.take_payment') }}
                </AppButton>
                <AppButton
                  v-else-if="canManage && quickStep(a)"
                  size="sm"
                  :variant="quickStep(a) === 'arrived' ? 'secondary' : 'primary'"
                  :loading="busyId === a.id"
                  @click.stop="step(a, quickStep(a)!)"
                >
                  {{ t(`bookings.actions.${quickStep(a)}`) }}
                </AppButton>
              </div>
            </article>
          </li>
        </ul>
        <RouterLink
          v-if="column.key === 'expected' && laterToday > 0"
          :to="{ name: 'bookings.calendar' }"
          class="mt-3 px-1 text-sm text-primary hover:underline"
        >
          {{ t('bookings.board.later_today', { count: laterToday }, laterToday) }}
        </RouterLink>
      </section>
    </div>

    <AppointmentPanel :appointment-id="selectedId" :timezone="timezone" @close="selectedId = null" @changed="load" @edit="edit" />
    <AppointmentDialog
      v-if="branchId"
      v-model:open="dialog.open"
      :branch-id="branchId"
      :timezone="timezone"
      :walk-in="dialog.walkIn"
      :appointment="dialog.appointment"
      :date="board?.date"
      @saved="load"
    />
  </div>
</template>
