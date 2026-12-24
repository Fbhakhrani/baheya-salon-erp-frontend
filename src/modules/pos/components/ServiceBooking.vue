<script setup lang="ts">
import { useSession } from '@/modules/auth/session'
import { ask } from '@/composables/useAsk'
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock, Search, UserRound } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { bookingsApi } from '@/modules/bookings/api'
import { businessToday, dayTitle } from '@/modules/bookings/time'
import { useSettings } from '@/modules/settings/store'
import type { CartBooking } from '@/modules/pos/cart'
import type { Availability, BookingDays, StaffRef } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

/**
 * Booking a service from the POS, the way the front desk works:
 *  - beautician first: the beautician, then a day she works and has time, then a free time;
 *  - day first: the day, a free time, then one of the beauticians free at that time;
 *  - walk-in: only the beautician, when the client asks for one.
 * Times already taken by other services in the cart are left out.
 */
export interface BookingPick {
  staffId: string | null
  requested: boolean
  booking?: CartBooking
}

const props = defineProps<{
  open: boolean
  service: { id: string; name_en: string; name_ar: string | null; duration_minutes: number; staff_ids: string[] } | null
  staff: StaffRef[]
  branchId: string
  timezone: string
  order: 'staff_first' | 'time_first'
  walkIn: boolean
  /** Other bookings in the cart. */
  taken: { staffId: string; startsAt: string; endsAt: string }[]
  /** Changing a booking already in the cart. */
  initial?: { staffId: string | null; date?: string } | null
  /** Moving a booked visit: its own time does not count as taken. */
  except?: string | null
  /** The till's cart: the times it holds do not count as taken. */
  cart?: string | null
}>()
const emit = defineEmits<{ 'update:open': [boolean]; pick: [BookingPick] }>()

const { t, locale } = useI18n()
const session = useSession()
const local = useLocalName()

type Step = 'staff' | 'date' | 'time' | 'slotStaff'
const step = ref<Step>('staff')
const staffId = ref<string | null>(null)
const date = ref<string | null>(null)
const days = ref<BookingDays | null>(null)
const availability = ref<Availability | null>(null)
const slot = ref<Availability['slots'][number] | null>(null)
const loading = ref(false)
const error = ref('')
/** Walk-in: who has free time today. */
const freeToday = ref<Set<string>>(new Set())

const eligible = computed(() => props.staff.filter((s) => !props.service?.staff_ids.length || props.service.staff_ids.includes(s.id)))

// ---------- Finding a beautician among many ----------

/** Cards drawn at once; the rest come with "Show more", so a long list stays quick. */
const PAGE = 60
const staffQuery = ref('')
const freeOnly = ref(false)
const shown = ref(PAGE)
const searchBox = ref<HTMLInputElement | null>(null)

const staffChoices = computed(() => {
  const base = step.value === 'slotStaff' ? eligible.value.filter((m) => slot.value?.staff_ids.includes(m.id)) : eligible.value
  const words = staffQuery.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const found = base.filter((m) => {
    if (props.walkIn && freeOnly.value && !freeToday.value.has(m.id)) return false
    const text = `${m.name_en} ${m.name_ar ?? ''} ${m.code ?? ''} ${m.job_title_en ?? ''} ${m.job_title_ar ?? ''}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
  // Walk-ins: whoever still has free time today comes first.
  return props.walkIn ? [...found].sort((a, b) => Number(freeToday.value.has(b.id)) - Number(freeToday.value.has(a.id))) : found
})
const freeCount = computed(() => eligible.value.filter((m) => freeToday.value.has(m.id)).length)

watch([staffQuery, freeOnly], () => (shown.value = PAGE))
watch(step, async (s) => {
  staffQuery.value = ''
  shown.value = PAGE
  if (s === 'staff' || s === 'slotStaff') {
    await nextTick()
    searchBox.value?.focus()
  }
})

// The search box appears once the list has loaded; put the cursor in it then.
watch(loading, async (busy) => {
  if (busy || (step.value !== 'staff' && step.value !== 'slotStaff')) return
  await nextTick()
  searchBox.value?.focus()
})

/** Enter picks the beautician when the search leaves only one, or the first match. */
function pickFirst(): void {
  const first = staffChoices.value[0]
  if (first) void chooseStaff(first.id)
}
const staffName = (id: string | null) => {
  const s = props.staff.find((m) => m.id === id)
  return s ? local(s) : ''
}

const steps = computed<Step[]>(() =>
  props.walkIn ? ['staff'] : props.order === 'staff_first' ? ['staff', 'date', 'time'] : ['date', 'time', 'slotStaff'],
)

watch(
  () => props.open,
  async (open) => {
    if (!open || !props.service) return
    error.value = ''
    availability.value = null
    slot.value = null
    days.value = null
    staffId.value = props.initial?.staffId ?? null
    date.value = props.initial?.date ?? null
    // Open on the month of the day already chosen (when changing a booking), or this month.
    month.value = (props.initial?.date ?? businessToday(props.timezone)).slice(0, 7)
    step.value = steps.value[0] ?? 'staff'
    staffQuery.value = ''
    freeOnly.value = false
    shown.value = PAGE
    if (step.value === 'staff') void nextTick(() => searchBox.value?.focus())
    if (props.walkIn) await loadToday()
    else if (step.value === 'date') await loadDays()
  },
)

async function run(job: () => Promise<void>): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    await job()
  } catch (e) {
    error.value = errorMessage(e, t('common.something_wrong'))
  } finally {
    loading.value = false
  }
}

// ---------- Months: bookings are taken up to the booking horizon (a year or two ahead) ----------
const settings = useSettings()
void settings.load()
/** The month shown, as YYYY-MM. */
const month = ref(businessToday(props.timezone).slice(0, 7))
const thisMonth = computed(() => businessToday(props.timezone).slice(0, 7))
const horizon = computed(() => Number(settings.values?.booking_horizon_months ?? 24))
const shiftMonth = (ym: string, by: number): string => {
  const [y, m] = ym.split('-').map(Number) as [number, number]
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const lastMonth = computed(() => shiftMonth(thisMonth.value, horizon.value))
const monthOptions = computed(() =>
  Array.from({ length: horizon.value + 1 }, (_, i) => {
    const ym = shiftMonth(thisMonth.value, i)
    return { value: ym, label: monthTitle(ym) }
  }),
)
function monthTitle(ym: string): string {
  return new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${ym}-15T12:00:00Z`))
}
async function goMonth(ym: string): Promise<void> {
  if (ym < thisMonth.value || ym > lastMonth.value) return
  month.value = ym
  await loadDays()
}

const loadDays = () =>
  run(async () => {
    // The month shown, from today when it is this month.
    const today = businessToday(props.timezone)
    const first = `${month.value}-01`
    const from = first < today ? today : first
    const [y, m] = month.value.split('-').map(Number) as [number, number]
    const inMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
    days.value = await bookingsApi.days({
      branch_id: props.branchId,
      service_id: props.service!.id,
      staff_member_id: props.order === 'staff_first' ? staffId.value : null,
      from,
      days: inMonth - Number(from.slice(8)) + 1,
      except: props.except ?? null,
      cart: props.cart ?? null,
    })
  })

const loadTimes = () =>
  run(async () => {
    availability.value = await bookingsApi.availability({
      branch_id: props.branchId,
      date: date.value!,
      service_id: props.service!.id,
      staff_member_id: props.order === 'staff_first' ? staffId.value : null,
      except: props.except ?? null,
      cart: props.cart ?? null,
    })
  })

const loadToday = () =>
  run(async () => {
    const today = await bookingsApi.availability({
      branch_id: props.branchId,
      date: businessToday(props.timezone),
      service_id: props.service!.id,
      cart: props.cart ?? null,
    })
    freeToday.value = new Set(today.slots.flatMap((s) => s.staff_ids))
  })

/** The calendar: weeks from Sunday, days before today left blank. */
const calendar = computed(() => {
  if (!days.value?.days.length) return []
  const first = new Date(`${days.value.days[0]!.date}T12:00:00Z`).getUTCDay()
  return [...Array<null>(first).fill(null), ...days.value.days]
})
const weekdays = computed(() =>
  Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2026, 0, 4 + i, 12)),
    ),
  ),
)
const dayNumber = (d: string) => Number(d.slice(8))
const monthLabel = (d: string) =>
  new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'short', timeZone: 'UTC' }).format(
    new Date(`${d}T12:00:00Z`),
  )

const endOf = (startsAt: string) => new Date(new Date(startsAt).getTime() + (props.service?.duration_minutes ?? 0) * 60_000).toISOString()
const clashes = (id: string, startsAt: string) => {
  const from = new Date(startsAt).getTime()
  const to = new Date(endOf(startsAt)).getTime()
  return props.taken.some((b) => b.staffId === id && new Date(b.startsAt).getTime() < to && new Date(b.endsAt).getTime() > from)
}

/** Free times, without those taken by the cart. */
const slots = computed(() =>
  (availability.value?.slots ?? [])
    .map((s) => ({ ...s, staff_ids: s.staff_ids.filter((id) => !clashes(id, s.starts_at)) }))
    .filter((s) => s.staff_ids.length > 0),
)

async function chooseStaff(id: string | null): Promise<void> {
  if (props.walkIn) {
    emit('pick', { staffId: id, requested: id !== null })
    emit('update:open', false)
    return
  }
  staffId.value = id
  if (step.value === 'slotStaff') return finish()
  step.value = 'date'
  await loadDays()
}

async function chooseDate(d: string): Promise<void> {
  date.value = d
  step.value = 'time'
  await loadTimes()
}

/** Why a manager books a full time (asked when she picks it); empty for a time with a seat free. */
const overCapacity = ref('')

async function chooseTime(s: Availability['slots'][number]): Promise<void> {
  overCapacity.value = ''
  if (s.full) {
    // Only a branch manager may book a full department, and she says why now, not at payment.
    if (!session.can('bookings.over_capacity')) return
    const reason = await ask.note(`${t('capacity.full_at', { time: s.time })} ${t('capacity.override_question')}`, { required: true })
    if (!reason?.trim()) return
    overCapacity.value = reason.trim()
  }
  slot.value = s
  if (props.order === 'staff_first') return finish()
  if (s.staff_ids.length === 1) {
    staffId.value = s.staff_ids[0]!
    return finish(false)
  }
  step.value = 'slotStaff'
}

function finish(requested = true): void {
  if (!slot.value || !date.value || !staffId.value) return
  emit('pick', {
    staffId: staffId.value,
    requested,
    booking: {
      date: date.value,
      time: slot.value.time,
      startsAt: slot.value.starts_at,
      endsAt: endOf(slot.value.starts_at),
      ...(overCapacity.value ? { overCapacity: overCapacity.value } : {}),
    },
  })
  emit('update:open', false)
}

async function back(): Promise<void> {
  const i = steps.value.indexOf(step.value)
  if (i <= 0) return
  step.value = steps.value[i - 1]!
  if (step.value === 'date' && !days.value) await loadDays()
}

const stepTitle = computed(
  () =>
    ({
      staff: t('pos.booking.choose_staff'),
      date: t('pos.booking.choose_date'),
      time: t('pos.booking.choose_time'),
      slotStaff: t('pos.booking.choose_staff'),
    })[step.value],
)
</script>

<template>
  <AppDialog :open="open" :title="service ? local(service) : ''" size="lg" @update:open="emit('update:open', $event)">
    <div class="space-y-4">
      <!-- Where we are -->
      <div v-if="!walkIn" class="flex flex-wrap items-center gap-2 text-xs">
        <span
          v-for="(s, i) in steps"
          :key="s"
          class="flex items-center gap-1.5 rounded-full px-2.5 py-1"
          :class="
            s === step ? 'bg-primary text-white' : steps.indexOf(step) > i ? 'bg-success-soft text-success' : 'bg-surface-muted text-muted'
          "
        >
          <component :is="s === 'date' ? CalendarDays : s === 'time' ? Clock : UserRound" class="size-3.5" />
          <template v-if="s === 'date' && date && steps.indexOf(step) > i">{{ dayTitle(date, locale) }}</template>
          <template v-else-if="s === 'time' && slot && steps.indexOf(step) > i">{{ slot.time }}</template>
          <template v-else-if="(s === 'staff' || s === 'slotStaff') && staffId && steps.indexOf(step) > i">{{
            staffName(staffId)
          }}</template>
          <template v-else>{{ t(`pos.booking.step_${s === 'slotStaff' ? 'staff' : s}`) }}</template>
        </span>
      </div>

      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-ink">{{ stepTitle }}</h3>
        <span class="text-xs text-muted">{{ t('bookings.duration_m', { m: service?.duration_minutes ?? 0 }) }}</span>
      </div>

      <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger" role="alert">{{ error }}</p>
      <div v-if="loading" class="grid place-items-center py-10"><AppSpinner /></div>

      <!-- Beautician -->
      <div v-else-if="step === 'staff' || step === 'slotStaff'" class="space-y-3">
        <div class="flex flex-wrap items-center gap-3">
          <div class="relative min-w-0 flex-1">
            <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              ref="searchBox"
              v-model="staffQuery"
              type="search"
              autocomplete="off"
              :aria-label="t('pos.booking.search_staff')"
              :placeholder="t('pos.booking.search_staff')"
              class="h-10 w-full rounded-lg border border-line ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
              @keydown.enter.prevent="pickFirst"
            />
          </div>
          <label v-if="walkIn" class="flex shrink-0 items-center gap-2 text-sm text-ink-soft">
            <input v-model="freeOnly" type="checkbox" class="size-4 rounded border-line accent-primary" />
            {{ t('pos.booking.free_only', { n: freeCount }) }}
          </label>
          <span class="shrink-0 text-xs text-muted">{{ t('pos.booking.staff_count', { n: staffChoices.length }) }}</span>
        </div>
        <div class="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto p-0.5 sm:grid-cols-3">
          <button
            v-if="walkIn && !staffQuery.trim()"
            type="button"
            class="flex min-h-16 items-center gap-2 rounded-lg border border-dashed border-line-strong p-3 text-start text-sm text-ink-soft hover:border-primary"
            @click="chooseStaff(null)"
          >
            <UserRound class="size-4" /> {{ t('pos.booking.anyone') }}
          </button>
          <button
            v-for="s in staffChoices.slice(0, shown)"
            :key="s.id"
            type="button"
            class="flex min-h-16 items-center gap-2.5 rounded-lg border p-3 text-start hover:border-primary hover:shadow-sm"
            :class="staffId === s.id ? 'border-primary bg-primary-soft' : 'border-line'"
            @click="chooseStaff(s.id)"
          >
            <span
              class="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white"
              :style="{ background: s.color ?? 'var(--color-primary)' }"
              >{{ local(s).slice(0, 1) }}</span
            >
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium text-ink">{{ local(s) }}</span>
              <span v-if="walkIn" class="block text-xs" :class="freeToday.has(s.id) ? 'text-success' : 'text-muted'">{{
                freeToday.has(s.id) ? t('pos.booking.free_today') : t('pos.booking.busy_today')
              }}</span>
              <span v-else-if="s.job_title_en" class="block truncate text-xs text-muted">{{
                local({ name_en: s.job_title_en, name_ar: s.job_title_ar ?? null })
              }}</span>
            </span>
          </button>
          <p v-if="!eligible.length" class="col-span-full py-6 text-center text-sm text-muted">{{ t('pos.booking.no_staff') }}</p>
          <p v-else-if="!staffChoices.length" class="col-span-full py-6 text-center text-sm text-muted">{{ t('common.no_results') }}</p>
          <button
            v-if="staffChoices.length > shown"
            type="button"
            class="col-span-full h-10 rounded-lg border border-dashed border-line-strong text-sm text-ink-soft hover:border-primary hover:text-ink"
            @click="shown += PAGE"
          >
            {{ t('pos.booking.show_more', { n: staffChoices.length - shown }) }}
          </button>
        </div>
      </div>

      <!-- Day -->
      <div v-else-if="step === 'date'">
        <div class="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            class="grid size-9 place-items-center rounded-lg border border-line hover:border-primary disabled:opacity-40"
            :disabled="month <= thisMonth || loading"
            :aria-label="t('pos.booking.prev_month')"
            @click="goMonth(shiftMonth(month, -1))"
          >
            <ChevronLeft class="size-4 rtl:rotate-180" />
          </button>
          <select
            :value="month"
            class="h-9 min-w-44 rounded-lg border border-line bg-surface px-3 text-center text-sm font-medium"
            :aria-label="t('pos.booking.month')"
            @change="goMonth(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="o in monthOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
          <button
            type="button"
            class="grid size-9 place-items-center rounded-lg border border-line hover:border-primary disabled:opacity-40"
            :disabled="month >= lastMonth || loading"
            :aria-label="t('pos.booking.next_month')"
            @click="goMonth(shiftMonth(month, 1))"
          >
            <ChevronRight class="size-4 rtl:rotate-180" />
          </button>
        </div>
        <div class="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
          <span v-for="w in weekdays" :key="w" class="py-1">{{ w }}</span>
        </div>
        <div class="grid grid-cols-7 gap-1">
          <template v-for="(d, i) in calendar" :key="d?.date ?? `pad-${i}`">
            <span v-if="!d" />
            <button
              v-else
              type="button"
              class="flex h-14 flex-col items-center justify-center rounded-lg border text-sm disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-muted disabled:text-subtle"
              :class="[
                date === d.date ? 'border-primary bg-primary text-white' : 'border-line hover:border-primary',
                d.date === days?.today && date !== d.date ? 'font-semibold text-primary' : '',
              ]"
              :disabled="!d.free"
              :title="d.free ? dayTitle(d.date, locale) : t('pos.booking.day_full')"
              @click="chooseDate(d.date)"
            >
              <span>{{ dayNumber(d.date) }}</span>
              <span v-if="dayNumber(d.date) === 1 || i === 0 || d === calendar.find(Boolean)" class="text-[10px] opacity-75">{{
                monthLabel(d.date)
              }}</span>
            </button>
          </template>
        </div>
        <p class="mt-2 text-xs text-muted">{{ t('pos.booking.days_hint') }}</p>
      </div>

      <!-- Time -->
      <div v-else-if="step === 'time'">
        <p v-if="date" class="mb-2 text-xs text-muted">{{ dayTitle(date, locale) }}</p>
        <div v-if="slots.length" class="grid grid-cols-4 gap-2 sm:grid-cols-6">
          <button
            v-for="s in slots"
            :key="s.time"
            type="button"
            dir="ltr"
            class="h-10 rounded-lg border border-line text-sm hover:border-primary hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-40"
            :class="[
              slot?.time === s.time ? 'border-primary bg-primary text-white' : '',
              s.full && slot?.time !== s.time ? 'border-dashed border-danger/40 bg-danger-soft/40 text-danger' : '',
            ]"
            :title="
              s.full ? t('capacity.full_hint') : order === 'time_first' ? t('pos.booking.free_staff', { n: s.staff_ids.length }) : undefined
            "
            :disabled="s.full && !session.can('bookings.over_capacity')"
            @click="chooseTime(s)"
          >
            {{ s.time }}<span v-if="s.full" class="ms-1 text-[10px]">{{ t('capacity.full') }}</span>
          </button>
        </div>
        <p v-else class="py-6 text-center text-sm text-muted">{{ t('pos.booking.no_times') }}</p>
      </div>
    </div>

    <template #footer>
      <AppButton v-if="!walkIn && steps.indexOf(step) > 0" :icon="locale === 'ar' ? ArrowRight : ArrowLeft" @click="back">{{
        t('common.back')
      }}</AppButton>
      <AppButton @click="emit('update:open', false)">{{ t('common.cancel') }}</AppButton>
    </template>
  </AppDialog>
</template>
