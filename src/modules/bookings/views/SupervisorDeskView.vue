<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Heart,
  MoreHorizontal,
  Package,
  PackageCheck,
  RefreshCw,
  Search,
  UserRound,
  UserRoundCog,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { bookingsApi } from '@/modules/bookings/api'
import AppointmentPanel from '@/modules/bookings/components/AppointmentPanel.vue'
import BranchMoveDialog from '@/modules/bookings/components/BranchMoveDialog.vue'
import MaterialIssueDialog from '@/modules/inventory/components/MaterialIssueDialog.vue'
import ClientPicker from '@/modules/bookings/components/ClientPicker.vue'
import DeskStaffDialog from '@/modules/bookings/components/DeskStaffDialog.vue'
import { statusTone } from '@/modules/bookings/status'
import { addDays, clock, dayTitle, duration, minutesBetween } from '@/modules/bookings/time'
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { clientsApi } from '@/modules/clients/api'
import ServiceBooking, { type BookingPick } from '@/modules/pos/components/ServiceBooking.vue'
import { useSettings } from '@/modules/settings/store'
import type { AppointmentStatus, DeskLine, DeskVisit, StaffRef, SupervisorDesk } from '@/types/api'

/**
 * The supervisor's desk, as in Macros: every service of the day with its own step. Walk-ins
 * get a beautician, clients are checked in when they sit down, services are marked done; a
 * service can be moved, given to another beautician or to another client before it starts.
 */
const { t, locale } = useI18n()
const session = useSession()
const toast = useToast()
const format = useFormat()
const settings = useSettings()
void settings.load()
const { branches, branchId, branch, load: loadBranches, choose } = useBookingBranch()

const desk = ref<SupervisorDesk | null>(null)
const date = ref<string | null>(null)
const loading = ref(false)
const tab = ref<'to_check_in' | 'in_service' | 'completed' | 'cancelled' | 'all'>('to_check_in')
const query = ref('')
const now = ref(new Date())
const busyId = ref<string | null>(null)
const menuId = ref<string | null>(null)
/** Where the open "more" menu sits: fixed on the page, so the table cannot cut it off. */
const menuStyle = ref<Record<string, string>>({})

type SortKey = 'default' | 'time' | 'client' | 'service' | 'staff' | 'waiting' | 'status' | 'invoice'
const sortKey = ref<SortKey>('default')
const sortDir = ref<'asc' | 'desc'>('asc')
const detailsId = ref<string | null>(null)

const timezone = computed(() => branch.value?.timezone ?? 'Asia/Riyadh')
const canManage = computed(() => session.can('bookings.manage'))
const isToday = computed(() => !desk.value || desk.value.date === desk.value.today)

async function load(): Promise<void> {
  if (!branchId.value) return
  loading.value = true
  try {
    desk.value = await bookingsApi.desk(branchId.value, date.value)
    now.value = new Date()
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  await loadBranches()
  await load()
})
watch([branchId, date], () => void load())

const visibility = useDocumentVisibility()
const anyDialog = computed(() => staffDialog.value.open || moveDialog.value.open || clientDialog.value.open || branchDialog.value.open)
useIntervalFn(() => {
  now.value = new Date()
  if (visibility.value === 'visible' && !anyDialog.value && isToday.value) void load()
}, 20_000)

function shiftDay(days: number): void {
  const base = desk.value?.date ?? desk.value?.today
  if (base) date.value = addDays(base, days)
}

// ---------- Rows ----------

const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const clientName = (v: DeskVisit) =>
  v.client ? (locale.value === 'ar' && v.client.full_name_ar) || v.client.full_name : v.guest_name || t('bookings.walk_in_guest')
const paid = (v: DeskVisit) => !!v.invoice_id
const payFirst = computed(() => settings.values?.pay_before_start !== false)

const STEPS: Record<typeof tab.value, AppointmentStatus[]> = {
  to_check_in: ['waiting', 'booked', 'confirmed', 'arrived'],
  in_service: ['in_service'],
  completed: ['completed'],
  cancelled: ['cancelled', 'no_show'],
  all: ['waiting', 'booked', 'confirmed', 'arrived', 'in_service', 'completed', 'cancelled', 'no_show'],
}

const rows = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const list = (desk.value?.visits ?? []).filter((v) => STEPS[tab.value].includes(v.status))
  const found = list.filter((v) => {
    const text = [
      v.code,
      v.queue_number ? `#${v.queue_number} ${v.queue_number}` : '',
      clientName(v),
      v.client?.mobile ?? '',
      ...v.lines.flatMap((l) => [local(l.service), l.staff ? local(l.staff) : '', l.invoice?.code ?? '']),
    ]
      .join(' ')
      .toLowerCase()
    return words.every((w) => text.includes(w))
  })
  const byDefault = (a: DeskVisit, b: DeskVisit) => {
    // Waiting walk-ins by queue number, then bookings by time.
    if (tab.value === 'to_check_in' && (a.status === 'waiting') !== (b.status === 'waiting')) return a.status === 'waiting' ? -1 : 1
    return (a.queue_number ?? 0) - (b.queue_number ?? 0) || a.starts_at.localeCompare(b.starts_at)
  }
  if (sortKey.value === 'default') return [...found].sort(byDefault)
  const text = (x: string) => x.toLocaleLowerCase(locale.value)
  const value = (v: DeskVisit): string | number => {
    switch (sortKey.value) {
      case 'time':
        return v.starts_at
      case 'client':
        return text(clientName(v))
      case 'service':
        return text(v.lines[0] ? local(v.lines[0].service) : '')
      case 'staff':
        return text(v.lines[0]?.staff ? local(v.lines[0].staff) : '\uffff')
      case 'waiting':
        // Longest wait first: walk-ins since they came, bookings since they were due.
        if (v.status === 'waiting' || v.status === 'arrived') return -since(v.arrived_at ?? v.created_at)
        if (v.status === 'booked' || v.status === 'confirmed') return Math.min(0, untilStart(v.starts_at))
        return 1
      case 'status':
        return STEPS.all.indexOf(v.status)
      case 'invoice':
        return v.lines[0]?.invoice?.code ?? '\uffff'
      default:
        return 0
    }
  }
  const dir = sortDir.value === 'asc' ? 1 : -1
  return [...found].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), locale.value)
    return c * dir || byDefault(a, b)
  })
})

/** Click a column: sort by it; again: the other way; a third time: back to the usual order. */
function sortBy(key: SortKey): void {
  if (sortKey.value !== key) {
    sortKey.value = key
    sortDir.value = 'asc'
  } else if (sortDir.value === 'asc') sortDir.value = 'desc'
  else sortKey.value = 'default'
}
const sortIcon = (key: SortKey) => (sortKey.value !== key ? ArrowUpDown : sortDir.value === 'asc' ? ArrowUp : ArrowDown)
const ariaSort = (key: SortKey) => (sortKey.value !== key ? 'none' : sortDir.value === 'asc' ? 'ascending' : 'descending')

function toggleMenu(v: DeskVisit, event: MouseEvent): void {
  if (menuId.value === v.id) {
    menuId.value = null
    return
  }
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const width = 232
  const rtl = document.documentElement.dir === 'rtl'
  const left = Math.min(Math.max(8, rtl ? rect.left : rect.right - width), window.innerWidth - width - 8)
  // Open upwards when there is no room below.
  const below = window.innerHeight - rect.bottom
  menuStyle.value =
    below < 300 && rect.top > below
      ? { left: `${left}px`, bottom: `${window.innerHeight - rect.top + 4}px`, width: `${width}px` }
      : { left: `${left}px`, top: `${rect.bottom + 4}px`, width: `${width}px` }
  menuId.value = v.id
}
const closeMenu = () => (menuId.value = null)
onMounted(() => {
  window.addEventListener('scroll', closeMenu, true)
  window.addEventListener('resize', closeMenu)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', closeMenu, true)
  window.removeEventListener('resize', closeMenu)
})

const since = (iso: string | null | undefined) => (iso ? Math.max(0, minutesBetween(iso, now.value)) : 0)
const untilStart = (iso: string) => minutesBetween(now.value, iso)

/** The one next step for a row. */
function nextStep(v: DeskVisit): { label: string; status?: AppointmentStatus; pay?: boolean; blocked?: string } | null {
  if (['waiting', 'booked', 'confirmed', 'arrived'].includes(v.status)) {
    if (!paid(v) && payFirst.value) return { label: t('bookings.take_payment'), pay: true }
    if (v.status === 'waiting' && !v.lines[0]?.staff)
      return { label: t('desk.check_in'), status: 'in_service', blocked: t('desk.choose_first') }
    return { label: t('desk.check_in'), status: 'in_service' }
  }
  if (v.status === 'in_service') {
    const waiting = materialsWaiting(v)
    if (waiting) return { label: t('desk.complete'), status: 'completed', blocked: t('desk.issue_first', { services: waiting }) }
    return { label: t('desk.complete'), status: 'completed' }
  }
  return null
}

// ---------- Materials before done ----------

const materialsFirst = computed(
  () => settings.values?.inventory_issue_materials !== false && settings.values?.materials_before_done !== false,
)
const canIssue = computed(() => session.can('inventory.issue'))
/** Paid services of this visit still waiting for their materials (none when the rule is off). */
function pendingLines(v: DeskVisit): DeskLine[] {
  return v.lines.filter((l) => l.materials === 'pending' && l.invoice && !l.invoice.refunded)
}
function materialsWaiting(v: DeskVisit): string {
  if (!materialsFirst.value) return ''
  return pendingLines(v)
    .map((l) => local(l.service))
    .join(locale.value === 'ar' ? '، ' : ', ')
}
const issueDialog = ref<{ open: boolean; lineId: string | null }>({ open: false, lineId: null })
function openIssue(line: DeskLine): void {
  if (!line.invoice) return
  menuId.value = null
  issueDialog.value = { open: true, lineId: line.invoice.invoice_line_id }
}

async function step(v: DeskVisit, status: AppointmentStatus, reason?: string): Promise<void> {
  busyId.value = v.id
  menuId.value = null
  try {
    await bookingsApi.setStatus(v.id, status, reason ? { reason } : {})
    toast.success(t(`desk.done.${status}`, { client: clientName(v) }))
    await load()
  } catch (e) {
    showError(e)
  } finally {
    busyId.value = null
  }
}

function showError(e: unknown): void {
  const invalid = validationErrors(e)
  toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
}

const canChangeStaff = (v: DeskVisit) => canManage.value && ['waiting', 'booked', 'confirmed', 'arrived'].includes(v.status)
const canMove = (v: DeskVisit) => canManage.value && ['booked', 'confirmed', 'arrived'].includes(v.status)
const canMoveBranch = (v: DeskVisit) =>
  canManage.value && branches.value.length > 1 && v.source !== 'walk_in' && ['booked', 'confirmed'].includes(v.status)
const branchDialog = ref<{ open: boolean; visit: DeskVisit | null; lineId: string | null }>({ open: false, visit: null, lineId: null })
function openBranch(v: DeskVisit, line: DeskLine): void {
  menuId.value = null
  branchDialog.value = { open: true, visit: v, lineId: line.id }
}
async function movedBranch(): Promise<void> {
  branchDialog.value.open = false
  await load()
}
const canChangeClient = (v: DeskVisit) => canManage.value && !['completed', 'cancelled', 'no_show'].includes(v.status)
const canCancel = (v: DeskVisit) => canManage.value && !paid(v) && ['waiting', 'booked', 'confirmed', 'arrived'].includes(v.status)
const canNoShow = (v: DeskVisit) => canManage.value && !paid(v) && ['booked', 'confirmed'].includes(v.status) && untilStart(v.starts_at) < 0

// ---------- Change beautician ----------

const staffDialog = ref<{ open: boolean; visit: DeskVisit | null; line: DeskLine | null }>({ open: false, visit: null, line: null })
const savingStaff = ref(false)
function openStaff(v: DeskVisit, line: DeskLine): void {
  menuId.value = null
  staffDialog.value = { open: true, visit: v, line }
}
async function pickStaff(staffId: string | null): Promise<void> {
  const { visit, line } = staffDialog.value
  if (!visit || !line) return
  savingStaff.value = true
  try {
    await bookingsApi.changeStaff(visit.id, line.id, staffId)
    toast.success(t('desk.staff_changed'))
    staffDialog.value.open = false
    await load()
  } catch (e) {
    showError(e)
  } finally {
    savingStaff.value = false
  }
}

/** Check in a walk-in with no beautician yet: choose one first, then start. */
async function checkIn(v: DeskVisit): Promise<void> {
  const next = nextStep(v)
  if (!next?.status) return
  if (next.blocked) {
    const line = v.lines[0]
    if (line) openStaff(v, line)
    return
  }
  await step(v, next.status)
}

// ---------- Reschedule ----------

const moveDialog = ref<{ open: boolean; visit: DeskVisit | null; line: DeskLine | null; staff: StaffRef[] }>({
  open: false,
  visit: null,
  line: null,
  staff: [],
})
const moveService = computed(() => {
  const line = moveDialog.value.line
  if (!line) return null
  return { ...line.service, duration_minutes: line.duration_minutes, staff_ids: moveDialog.value.staff.map((m) => m.id) }
})
/** Opens the day-and-time picker with the staff who do the service at the branch. */
async function openMove(v: DeskVisit, line: DeskLine): Promise<void> {
  menuId.value = null
  if (!branchId.value) return
  try {
    const who = await bookingsApi.availability({ branch_id: branchId.value, date: v.date, service_id: line.service.id, except: v.id })
    moveDialog.value = { open: true, visit: v, line, staff: who.staff }
  } catch (e) {
    showError(e)
  }
}
async function moved(pick: BookingPick): Promise<void> {
  const { visit, line } = moveDialog.value
  if (!visit || !line || !pick.booking) return
  try {
    await bookingsApi.move(visit.id, { line_id: line.id, date: pick.booking.date, start: pick.booking.time, staff_member_id: pick.staffId })
    toast.success(t('desk.moved', { day: dayTitle(pick.booking.date, locale.value), time: pick.booking.time }))
    await load()
  } catch (e) {
    showError(e)
  }
}

// ---------- Change client ----------

const clientDialog = ref<{ open: boolean; visit: DeskVisit | null }>({ open: false, visit: null })
const newClientPick = ref<PickedClient | null>(null)
const newClientForm = ref<NewClient | null>(null)
const savingClient = ref(false)
function openClient(v: DeskVisit): void {
  menuId.value = null
  newClientPick.value = null
  newClientForm.value = null
  clientDialog.value = { open: true, visit: v }
}
async function saveClient(): Promise<void> {
  const visit = clientDialog.value.visit
  if (!visit) return
  savingClient.value = true
  try {
    let id = newClientPick.value?.id ?? null
    if (!id && newClientForm.value?.first_name && newClientForm.value.mobile) {
      id = (await clientsApi.create({ ...newClientForm.value })).id
    }
    if (!id) return
    await bookingsApi.changeClient(visit.id, id)
    toast.success(t('desk.client_changed'))
    clientDialog.value.open = false
    await load()
  } catch (e) {
    showError(e)
  } finally {
    savingClient.value = false
  }
}

// ---------- Cancel ----------

const cancelDialog = ref<{ open: boolean; visit: DeskVisit | null; reason: string }>({ open: false, visit: null, reason: '' })
function openCancel(v: DeskVisit): void {
  menuId.value = null
  cancelDialog.value = { open: true, visit: v, reason: '' }
}
async function confirmCancel(): Promise<void> {
  const v = cancelDialog.value.visit
  if (!v) return
  cancelDialog.value.open = false
  await step(v, 'cancelled', cancelDialog.value.reason || undefined)
}

const headers = computed<{ key: string; label: string; sort?: SortKey; class?: string }[]>(() => [
  { key: 'when', label: t('desk.cols.when'), sort: 'time', class: 'w-24' },
  { key: 'client', label: t('desk.cols.client'), sort: 'client' },
  { key: 'service', label: t('desk.cols.service'), sort: 'service' },
  { key: 'invoice', label: t('desk.cols.invoice'), sort: 'invoice', class: 'hidden lg:table-cell' },
  { key: 'status', label: t('desk.cols.status'), sort: 'status', class: 'hidden md:table-cell' },
])
const sortOptions = computed(() =>
  (['default', 'time', 'waiting', 'client', 'staff', 'service', 'status', 'invoice'] as const).map((k) => ({
    value: k,
    label: t(`desk.sort.${k}`),
  })),
)

const materialTone = { none: 'neutral', pending: 'warning', issued: 'success' } as const
const tabs = computed(() => [
  { key: 'to_check_in' as const, label: t('desk.tabs.to_check_in'), n: desk.value?.counts.to_check_in },
  { key: 'in_service' as const, label: t('desk.tabs.in_service'), n: desk.value?.counts.in_service },
  { key: 'completed' as const, label: t('desk.tabs.completed'), n: desk.value?.counts.completed },
  { key: 'cancelled' as const, label: t('desk.tabs.cancelled'), n: desk.value?.counts.cancelled },
  { key: 'all' as const, label: t('desk.tabs.all'), n: desk.value?.visits.length },
])
</script>

<template>
  <div>
    <PageHeader :title="t('desk.title')" :subtitle="t('desk.subtitle')">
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
        <div class="flex items-center rounded-lg border border-line bg-surface">
          <button
            type="button"
            class="grid size-10 place-items-center text-muted hover:text-ink"
            :aria-label="t('desk.previous_day')"
            @click="shiftDay(-1)"
          >
            <ChevronLeft class="size-4 rtl:rotate-180" />
          </button>
          <button type="button" class="h-10 min-w-36 px-2 text-sm font-medium text-ink" @click="date = null">
            {{ desk ? (isToday ? t('desk.today') : dayTitle(desk.date, locale)) : '…' }}
          </button>
          <button
            type="button"
            class="grid size-10 place-items-center text-muted hover:text-ink"
            :aria-label="t('desk.next_day')"
            @click="shiftDay(1)"
          >
            <ChevronRight class="size-4 rtl:rotate-180" />
          </button>
        </div>
        <AppButton :icon="RefreshCw" :loading="loading" :aria-label="t('desk.refresh')" @click="load" />
      </template>
    </PageHeader>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="inline-flex flex-wrap rounded-lg border border-line bg-surface p-0.5" role="tablist">
        <button
          v-for="x in tabs"
          :key="x.key"
          type="button"
          role="tab"
          :aria-selected="tab === x.key"
          class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm"
          :class="tab === x.key ? 'bg-primary font-medium text-white' : 'text-ink-soft hover:text-ink'"
          @click="tab = x.key"
        >
          {{ x.label }}
          <span
            class="rounded-full px-1.5 text-xs tabular-nums"
            :class="tab === x.key ? 'bg-white/20 text-white' : 'bg-surface-muted text-muted'"
            >{{ x.n ?? 0 }}</span
          >
        </button>
      </div>
      <div class="relative min-w-56 flex-1">
        <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          v-model="query"
          type="search"
          :aria-label="t('desk.search')"
          :placeholder="t('desk.search')"
          class="h-10 w-full rounded-lg border border-line bg-surface ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
        />
      </div>
      <div class="flex items-center rounded-lg border border-line bg-surface">
        <label class="sr-only" for="desk-sort">{{ t('desk.sort_by') }}</label>
        <select id="desk-sort" v-model="sortKey" class="h-10 rounded-s-lg bg-transparent ps-3 pe-2 text-sm" @change="sortDir = 'asc'">
          <option v-for="o in sortOptions" :key="o.value" :value="o.value">{{ t('desk.sort_by') }}: {{ o.label }}</option>
        </select>
        <button
          type="button"
          class="grid size-10 place-items-center border-s border-line text-muted hover:text-ink disabled:opacity-40"
          :disabled="sortKey === 'default'"
          :aria-label="sortDir === 'asc' ? t('desk.sort_desc') : t('desk.sort_asc')"
          :title="sortDir === 'asc' ? t('desk.sort_desc') : t('desk.sort_asc')"
          @click="sortDir = sortDir === 'asc' ? 'desc' : 'asc'"
        >
          <component :is="sortDir === 'asc' ? ArrowUp : ArrowDown" class="size-4" />
        </button>
      </div>
    </div>

    <div class="overflow-hidden rounded-(--radius-card) border border-line bg-surface">
      <div v-if="!desk" class="grid place-items-center py-16"><AppSpinner /></div>
      <table v-else class="w-full text-sm">
        <thead class="border-b border-line bg-surface-muted/60 text-xs text-muted">
          <tr>
            <th
              v-for="col in headers"
              :key="col.key"
              class="px-4 py-2.5 text-start font-medium"
              :class="col.class"
              :aria-sort="col.sort ? ariaSort(col.sort) : undefined"
            >
              <button
                v-if="col.sort"
                type="button"
                class="inline-flex items-center gap-1 hover:text-ink"
                :class="sortKey === col.sort ? 'text-ink' : ''"
                @click="sortBy(col.sort)"
              >
                {{ col.label }} <component :is="sortIcon(col.sort)" class="size-3" />
              </button>
            </th>
            <th class="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="v in rows" :key="v.id" class="align-top hover:bg-surface-muted/40">
            <!-- Queue number or booked time -->
            <td class="px-4 py-3">
              <span
                v-if="v.queue_number"
                class="grid size-9 place-items-center rounded-full bg-ink text-sm font-bold text-white"
                :title="t('bookings.walk_in')"
                >{{ v.queue_number }}</span
              >
              <span v-else class="font-medium text-ink" dir="ltr">{{ clock(v.starts_at, timezone) }}</span>
              <span
                v-if="!v.queue_number && ['booked', 'confirmed'].includes(v.status) && isToday"
                class="mt-0.5 block text-xs"
                :class="untilStart(v.starts_at) < 0 ? 'font-medium text-danger' : 'text-muted'"
                >{{
                  untilStart(v.starts_at) < 0
                    ? t('bookings.board.late', { time: duration(-untilStart(v.starts_at), t) })
                    : t('bookings.board.in_minutes', { time: duration(untilStart(v.starts_at), t) })
                }}</span
              >
            </td>

            <!-- Client -->
            <td class="px-4 py-3">
              <button type="button" class="text-start font-medium text-ink hover:underline" @click="detailsId = v.id">
                {{ clientName(v) }}
              </button>
              <span v-if="v.client?.mobile" class="block text-xs text-muted" dir="ltr">{{ format.phone(v.client.mobile) }}</span>
              <span v-if="v.client?.allergies" class="mt-0.5 flex items-center gap-1 text-xs text-danger"
                ><AlertTriangle class="size-3" />{{ v.client.allergies }}</span
              >
            </td>

            <!-- Service and beautician -->
            <td class="px-4 py-3">
              <div v-for="line in v.lines" :key="line.id" class="mb-1 last:mb-0">
                <span class="font-medium text-ink">{{ local(line.service) }}</span>
                <span class="ms-1 text-xs text-muted">{{ t('bookings.duration_m', { m: line.duration_minutes }) }}</span>
                <span class="flex flex-wrap items-center gap-1.5 text-xs">
                  <span v-if="line.staff" class="flex items-center gap-1 text-ink-soft">
                    <span class="size-2 rounded-full" :style="{ background: line.staff.color ?? 'var(--color-primary)' }" />
                    {{ local(line.staff) }}
                    <Heart v-if="line.staff_requested" class="size-3 fill-brand text-brand" :aria-label="t('bookings.requested')" />
                  </span>
                  <button
                    v-else-if="canChangeStaff(v)"
                    type="button"
                    class="flex items-center gap-1 font-medium text-warning hover:underline"
                    @click="openStaff(v, line)"
                  >
                    <UserRound class="size-3" />{{ t('desk.choose_staff') }}
                  </button>
                  <span v-else class="text-muted">{{ t('bookings.any_staff') }}</span>
                  <button
                    v-if="line.materials === 'pending' && line.invoice && canIssue"
                    type="button"
                    class="rounded-full focus-visible:ring-2 focus-visible:ring-primary"
                    :title="t('desk.issue_materials')"
                    @click="openIssue(line)"
                  >
                    <AppBadge tone="warning" class="cursor-pointer hover:underline"
                      ><Package class="me-1 inline size-3" />{{ t('desk.materials.pending') }}</AppBadge
                    >
                  </button>
                  <AppBadge v-else-if="line.materials !== 'none'" :tone="materialTone[line.materials]">
                    <component :is="line.materials === 'issued' ? PackageCheck : Package" class="me-1 inline size-3" />{{
                      t(`desk.materials.${line.materials}`)
                    }}
                  </AppBadge>
                </span>
              </div>
            </td>

            <!-- Invoice -->
            <td class="hidden px-4 py-3 lg:table-cell">
              <template v-if="v.lines[0]?.invoice">
                <RouterLink
                  :to="{ name: 'invoice.print', params: { id: v.lines[0].invoice.id } }"
                  target="_blank"
                  class="font-mono text-xs text-primary hover:underline"
                  >{{ v.lines[0].invoice.code }}</RouterLink
                >
                <AppBadge v-if="v.lines[0].invoice.refunded" tone="danger" class="ms-1">{{ t('desk.refunded') }}</AppBadge>
              </template>
              <AppBadge v-else :tone="v.reserved_until ? 'warning' : 'neutral'">{{
                v.reserved_until ? t('desk.reserved') : t('desk.not_paid')
              }}</AppBadge>
            </td>

            <!-- Step -->
            <td class="hidden px-4 py-3 md:table-cell">
              <AppBadge :tone="statusTone[v.status]">{{ t(`bookings.statuses.${v.status}`) }}</AppBadge>
              <span class="mt-1 block text-xs text-muted" dir="auto">
                <template v-if="v.status === 'waiting'">{{
                  t('bookings.board.waiting_for', { time: duration(since(v.arrived_at ?? v.created_at), t) })
                }}</template>
                <template v-else-if="v.status === 'in_service'"
                  >{{ t('desk.started', { time: v.started_at ? clock(v.started_at, timezone) : '' }) }} ·
                  {{ t('bookings.board.ends_at', { time: clock(v.ends_at, timezone) }) }}</template
                >
                <template v-else-if="v.status === 'completed' && v.completed_at">{{
                  t('desk.finished', { time: clock(v.completed_at, timezone) })
                }}</template>
                <template v-else-if="v.cancel_reason">{{ v.cancel_reason }}</template>
              </span>
            </td>

            <!-- Actions -->
            <td class="px-4 py-3">
              <div class="flex items-center justify-end gap-1.5">
                <template v-if="nextStep(v) && canManage">
                  <AppButton
                    v-if="nextStep(v)!.pay"
                    v-show="session.can('sales.sell')"
                    size="sm"
                    variant="primary"
                    :to="{ name: 'pos', query: { appointment: v.id } }"
                    >{{ nextStep(v)!.label }}</AppButton
                  >
                  <AppButton
                    v-else-if="v.status === 'in_service' && nextStep(v)!.blocked && canIssue"
                    size="sm"
                    variant="primary"
                    :icon="Package"
                    :title="nextStep(v)!.blocked"
                    @click="openIssue(pendingLines(v)[0]!)"
                    >{{ t('desk.issue_materials') }}</AppButton
                  >
                  <AppButton
                    v-else
                    size="sm"
                    :variant="v.status === 'in_service' ? 'primary' : 'secondary'"
                    :disabled="v.status === 'in_service' && !!nextStep(v)!.blocked"
                    :loading="busyId === v.id"
                    :title="nextStep(v)!.blocked"
                    @click="v.status === 'in_service' ? step(v, 'completed') : checkIn(v)"
                    >{{ nextStep(v)!.label }}</AppButton
                  >
                </template>
                <div v-if="canChangeStaff(v) || canMove(v) || canMoveBranch(v) || canChangeClient(v) || canCancel(v)" class="relative">
                  <AppButton
                    size="sm"
                    variant="ghost"
                    :icon="MoreHorizontal"
                    :aria-label="t('desk.more')"
                    :aria-expanded="menuId === v.id"
                    aria-haspopup="menu"
                    @click="toggleMenu(v, $event)"
                  />
                  <Teleport to="body">
                    <div v-if="menuId === v.id" class="fixed inset-0 z-40" @click="closeMenu" />
                    <div
                      v-if="menuId === v.id"
                      class="fixed z-50 max-h-[70vh] overflow-y-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg"
                      :style="menuStyle"
                      role="menu"
                      @keydown.esc="closeMenu"
                    >
                      <!-- Per service: who does it and when; with several services, under each one's name. -->
                      <template v-for="line in canChangeStaff(v) || canMove(v) ? v.lines : []" :key="`l-${line.id}`">
                        <p
                          v-if="v.lines.length > 1"
                          class="truncate border-t border-line px-3 pt-2 pb-1 text-[11px] font-semibold text-muted first:border-t-0"
                        >
                          {{ local(line.service) }}
                        </p>
                        <button
                          v-if="canChangeStaff(v)"
                          type="button"
                          role="menuitem"
                          class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
                          @click="openStaff(v, line)"
                        >
                          <UserRoundCog class="size-4 text-muted" />{{ line.staff ? t('desk.change_staff') : t('desk.choose_staff') }}
                        </button>
                        <button
                          v-if="canMove(v)"
                          type="button"
                          role="menuitem"
                          class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
                          @click="openMove(v, line)"
                        >
                          <CalendarClock class="size-4 text-muted" />{{ t('desk.reschedule') }}
                        </button>
                      </template>
                      <div v-if="v.lines.length > 1 && (canChangeStaff(v) || canMove(v))" class="border-t border-line" />
                      <button
                        v-if="canMoveBranch(v)"
                        type="button"
                        role="menuitem"
                        class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
                        @click="openBranch(v, v.lines[0]!)"
                      >
                        <Building2 class="size-4 text-muted" />{{ t('bookings.branch_move.menu') }}
                      </button>
                      <button
                        v-if="canChangeClient(v)"
                        type="button"
                        role="menuitem"
                        class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
                        @click="openClient(v)"
                      >
                        <UserRound class="size-4 text-muted" />{{ t('desk.change_client') }}
                      </button>
                      <button
                        v-if="canNoShow(v)"
                        type="button"
                        role="menuitem"
                        class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
                        @click="step(v, 'no_show')"
                      >
                        {{ t('bookings.actions.no_show') }}
                      </button>
                      <button
                        v-if="canCancel(v)"
                        type="button"
                        role="menuitem"
                        class="flex w-full items-center gap-2 px-3 py-2 text-start text-danger hover:bg-danger-soft"
                        @click="openCancel(v)"
                      >
                        {{ t('desk.cancel') }}
                      </button>
                      <p
                        v-if="paid(v) && ['waiting', 'booked', 'confirmed', 'arrived'].includes(v.status)"
                        class="border-t border-line px-3 py-2 text-xs text-muted"
                      >
                        {{ t('desk.paid_cancel_hint') }}
                      </p>
                    </div>
                  </Teleport>
                </div>
              </div>
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td colspan="6" class="px-4 py-12 text-center text-sm text-muted">
              {{ query ? t('common.no_results') : t(`desk.empty.${tab}`) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppointmentPanel :appointment-id="detailsId" :timezone="timezone" @close="detailsId = null" @changed="load" />

    <DeskStaffDialog
      v-if="branchId"
      v-model:open="staffDialog.open"
      :visit="staffDialog.visit"
      :line="staffDialog.line"
      :branch-id="branchId"
      :timezone="timezone"
      :saving="savingStaff"
      @pick="pickStaff"
    />

    <ServiceBooking
      v-if="branchId"
      v-model:open="moveDialog.open"
      :service="moveService"
      :staff="moveDialog.staff"
      :branch-id="branchId"
      :timezone="timezone"
      order="time_first"
      :walk-in="false"
      :taken="[]"
      :initial="moveDialog.line ? { staffId: moveDialog.line.staff?.id ?? null, date: moveDialog.visit?.date } : null"
      :except="moveDialog.visit?.id"
      @pick="moved"
    />

    <MaterialIssueDialog v-model:open="issueDialog.open" :invoice-line-id="issueDialog.lineId" @changed="load" />
    <BranchMoveDialog
      v-if="branchDialog.visit"
      v-model:open="branchDialog.open"
      :visit="branchDialog.visit"
      :line-id="branchDialog.lineId"
      @moved="movedBranch"
    />

    <AppDialog v-model:open="clientDialog.open" :title="t('desk.change_client')">
      <p class="mb-3 text-sm text-muted">{{ t('desk.change_client_hint') }}</p>
      <ClientPicker v-model:client="newClientPick" v-model:new-client="newClientForm" />
      <template #footer>
        <AppButton @click="clientDialog.open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton
          variant="primary"
          :loading="savingClient"
          :disabled="!newClientPick && !(newClientForm?.first_name && newClientForm?.mobile)"
          @click="saveClient"
          >{{ t('common.save') }}</AppButton
        >
      </template>
    </AppDialog>

    <AppDialog v-model:open="cancelDialog.open" :title="t('desk.cancel')">
      <label class="block">
        <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('desk.cancel_reason') }}</span>
        <input v-model="cancelDialog.reason" type="text" maxlength="255" class="h-10 w-full rounded-lg border border-line px-3 text-sm" />
      </label>
      <template #footer>
        <AppButton @click="cancelDialog.open = false">{{ t('common.back') }}</AppButton>
        <AppButton variant="danger" @click="confirmCancel">{{ t('desk.cancel') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
