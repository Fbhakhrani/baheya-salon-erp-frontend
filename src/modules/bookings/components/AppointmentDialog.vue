<script setup lang="ts">
import { useSession } from '@/modules/auth/session'
import { Heart, Plus, Trash2 } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { bookingsApi, type AppointmentInput } from '@/modules/bookings/api'
import ClientPicker from '@/modules/bookings/components/ClientPicker.vue'
import { clock, duration as formatDuration } from '@/modules/bookings/time'
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import type { Appointment, AppointmentSource, Availability, BookingOptions } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

const open = defineModel<boolean>('open', { default: false })
/**
 * New booking, walk-in, or changes to one. Each service gets a staff member ("any" picks the
 * first free one) and, on bookings, a start time from the free times of that day.
 */
const props = defineProps<{
  branchId: string
  timezone: string
  walkIn?: boolean
  appointment?: Appointment | null
  date?: string
  start?: string | null
  staffId?: string | null
}>()
const emit = defineEmits<{ saved: [appointment: Appointment] }>()

const { t } = useI18n()
const session = useSession()
const toast = useToast()
const format = useFormat()

interface LineDraft {
  key: number
  service_id: string | null
  staff_member_id: string | null
  staff_requested: boolean
  /** "HH:mm"; null on later services = right after the previous one. */
  start: string | null
  slots: Availability['slots']
  loading: boolean
}

let nextKey = 1
const options = ref<BookingOptions | null>(null)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref('')
interface FormState {
  date: string
  client: PickedClient | null
  newClient: NewClient | null
  guestName: string | null
  source: Exclude<AppointmentSource, 'walk_in'>
  confirmed: boolean
  startNow: boolean
  notes: string | null
  lines: LineDraft[]
}
const form = reactive<FormState>({
  date: '',
  client: null,
  newClient: null,
  guestName: null,
  source: 'phone',
  confirmed: false,
  startNow: false,
  notes: '',
  lines: [],
})

const editing = computed(() => props.appointment ?? null)
const isWalkIn = computed(() => (editing.value ? editing.value.source === 'walk_in' : !!props.walkIn))
const title = computed(() => {
  if (editing.value) return t('bookings.edit_title', { code: editing.value.code })
  return isWalkIn.value ? t('bookings.new_walk_in') : t('bookings.new_booking')
})

const blankLine = (overrides: Partial<LineDraft> = {}): LineDraft => ({
  key: nextKey++,
  service_id: null,
  staff_member_id: null,
  staff_requested: false,
  start: null,
  slots: [],
  loading: false,
  ...overrides,
})

async function reset(): Promise<void> {
  errors.value = {}
  generalError.value = ''
  options.value = await bookingsApi.options(props.branchId)
  const a = editing.value

  if (a) {
    form.date = a.date
    form.client = a.client
    form.newClient = null
    form.guestName = a.client ? null : (a.guest_name ?? '')
    form.source = a.source === 'walk_in' ? 'front_desk' : a.source
    form.notes = a.notes ?? ''
    let previousEnd: string | null = null
    form.lines = (a.lines ?? []).map((line) => {
      const draft = blankLine({
        service_id: line.service.id,
        staff_member_id: line.staff?.id ?? null,
        staff_requested: line.staff_requested,
        start: previousEnd === line.starts_at ? null : clock(line.starts_at, props.timezone),
      })
      previousEnd = line.ends_at
      return draft
    })
  } else {
    form.date = props.date ?? ''
    form.client = null
    form.newClient = null
    form.guestName = null
    form.source = 'phone'
    form.confirmed = false
    form.startNow = false
    form.notes = ''
    form.lines = [blankLine({ staff_member_id: props.staffId ?? null, start: props.start ?? null })]
  }
}

watch(open, (value) => {
  if (value) void reset()
})

const serviceById = computed(() => new Map((options.value?.services ?? []).map((s) => [s.id, s])))
const staffById = computed(() => new Map((options.value?.staff ?? []).map((s) => [s.id, s])))
const local = useLocalName()

/** Services grouped by category for the select. */
const serviceGroups = computed(() => {
  const groups = new Map<string, { label: string; services: BookingOptions['services'] }>()
  for (const service of options.value?.services ?? []) {
    const key = service.category?.id ?? '-'
    if (!groups.has(key))
      groups.set(key, { label: service.category ? local(service.category) : t('bookings.other_services'), services: [] })
    groups.get(key)!.services.push(service)
  }
  return [...groups.values()]
})

function staffOptions(line: LineDraft): { value: string | null; label: string }[] {
  const service = line.service_id ? serviceById.value.get(line.service_id) : null
  const able = (options.value?.staff ?? []).filter((s) => !service || service.staff_ids.includes(s.id))
  return [{ value: null, label: t('bookings.any_staff') }, ...able.map((s) => ({ value: s.id, label: local(s) }))]
}

/** Each line's start and end in minutes after midnight, chaining "right after" lines. */
const timeline = computed(() => {
  let previousEnd: number | null = null
  return form.lines.map((line) => {
    const service = line.service_id ? serviceById.value.get(line.service_id) : null
    const minutes = service?.duration_minutes ?? 0
    let start: number | null = previousEnd
    if (line.start) {
      const [h, m] = line.start.split(':').map(Number) as [number, number]
      start = (h < 6 ? h + 24 : h) * 60 + m
    }
    const end = start === null ? null : start + minutes
    previousEnd = end
    return { start, end, minutes }
  })
})

const hhmm = (minutes: number | null) =>
  minutes === null ? '' : `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

function timeOptions(line: LineDraft, index: number): { value: string | null; label: string; disabled?: boolean }[] {
  const free = line.slots.filter((slot) => !line.staff_member_id || slot.staff_ids.includes(line.staff_member_id))
  // A full department: shown, and only a manager (asked for a reason on saving) can book it.
  const list: { value: string | null; label: string; disabled?: boolean }[] = free.map((slot) => ({
    value: slot.time,
    label: slot.full ? `${slot.time} · ${t('capacity.full')}` : slot.time,
    disabled: slot.full && !session.can('bookings.over_capacity'),
  }))
  if (line.start && !list.some((o) => o.value === line.start)) {
    const known = line.service_id && !line.loading
    list.unshift({ value: line.start, label: known ? `${line.start} · ${t('bookings.not_free')}` : line.start })
  }
  if (index > 0) {
    const after = timeline.value[index - 1]?.end ?? null
    list.unshift({ value: null, label: after === null ? t('bookings.right_after') : t('bookings.right_after_at', { time: hhmm(after) }) })
  } else if (!line.start) {
    list.unshift({
      value: null,
      label: line.loading ? t('bookings.loading_times') : free.length ? t('bookings.choose_time') : t('bookings.no_free_times'),
    })
  }
  return list
}

async function loadSlots(line: LineDraft): Promise<void> {
  if (isWalkIn.value || !line.service_id || !form.date) {
    line.slots = []
    return
  }
  line.loading = true
  try {
    const result = await bookingsApi.availability({
      branch_id: props.branchId,
      date: form.date,
      service_id: line.service_id,
      except: editing.value?.id ?? null,
    })
    line.slots = result.slots
  } finally {
    line.loading = false
  }
}

watch(
  () => form.lines.map((l) => `${l.key}|${l.service_id}`).join(',') + form.date,
  () => form.lines.forEach((line) => void loadSlots(line)),
)

function onServiceChange(line: LineDraft): void {
  const service = line.service_id ? serviceById.value.get(line.service_id) : null
  if (service && line.staff_member_id && !service.staff_ids.includes(line.staff_member_id)) {
    line.staff_member_id = null
    line.staff_requested = false
  }
}

const total = computed(() =>
  form.lines.reduce((sum, line) => sum + Number((line.service_id && serviceById.value.get(line.service_id)?.price) || 0), 0),
)

const sources = computed(() =>
  (['phone', 'whatsapp', 'front_desk', 'online'] as const).map((value) => ({ value, label: t(`bookings.sources.${value}`) })),
)

async function submit(): Promise<void> {
  errors.value = {}
  generalError.value = ''
  if (form.lines.some((l) => !l.service_id)) {
    generalError.value = t('bookings.choose_services')
    return
  }

  const client: Partial<AppointmentInput> = form.client
    ? { client_id: form.client.id }
    : form.newClient
      ? {
          client_id: null,
          client: { first_name: form.newClient.first_name, last_name: form.newClient.last_name || null, mobile: form.newClient.mobile },
        }
      : isWalkIn.value
        ? { client_id: null, guest_name: form.guestName || null }
        : {}

  const input: AppointmentInput = {
    branch_id: props.branchId,
    notes: form.notes || null,
    ...client,
    ...(isWalkIn.value
      ? editing.value
        ? {}
        : { walk_in: true, start_now: form.startNow }
      : {
          date: form.date,
          source: form.source,
          ...(editing.value ? {} : { status: form.confirmed ? ('confirmed' as const) : ('booked' as const) }),
        }),
    lines: form.lines.map((line) => ({
      service_id: line.service_id!,
      staff_member_id: line.staff_member_id,
      staff_requested: line.staff_member_id ? line.staff_requested : false,
      ...(isWalkIn.value ? {} : { start: line.start }),
    })),
  }

  saving.value = true
  try {
    const saved = editing.value ? await bookingsApi.update(editing.value.id, input) : await bookingsApi.create(input)
    toast.success(
      editing.value
        ? t('bookings.saved')
        : isWalkIn.value
          ? t('bookings.walk_in_added', { number: saved.queue_number })
          : t('bookings.booked', { code: saved.code }),
    )
    emit('saved', saved)
    open.value = false
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) {
      errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, messages]) => [key, messages[0] ?? '']))
      const shown = new Set(['client_id', 'client.first_name', 'client.last_name', 'client.mobile', 'guest_name', 'date', 'notes'])
      const unplaced = Object.entries(errors.value).find(([key]) => !shown.has(key) && !/^lines\.\d+\./.test(key))
      generalError.value = unplaced?.[1] ?? ''
    } else {
      generalError.value = errorMessage(e, t('common.something_wrong'))
    }
  } finally {
    saving.value = false
  }
}

const lineError = (index: number, field: string) => errors.value[`lines.${index}.${field}`]
</script>

<template>
  <AppDialog v-model:open="open" :title="title" size="lg">
    <form id="appointment-form" class="flex flex-col gap-5" @submit.prevent="submit">
      <ClientPicker
        v-model:client="form.client"
        v-model:new-client="form.newClient"
        v-model:guest-name="form.guestName"
        :allow-guest="isWalkIn"
        :error="errors.client_id"
        :errors="errors"
      />

      <div v-if="!isWalkIn" class="grid gap-4 sm:grid-cols-3">
        <AppInput v-model="form.date" type="date" :label="t('bookings.date')" required :error="errors.date" />
        <AppSelect v-model="form.source" :options="sources" :label="t('bookings.booked_by')" />
        <div v-if="!editing" class="flex items-end pb-2.5">
          <AppCheckbox v-model="form.confirmed" :label="t('bookings.already_confirmed')" />
        </div>
      </div>

      <!-- Services -->
      <div>
        <p class="mb-2 text-sm font-medium text-ink-soft">{{ t('bookings.services') }}</p>
        <div class="flex flex-col gap-3">
          <div v-for="(line, index) in form.lines" :key="line.key" class="rounded-lg border border-line p-3">
            <div class="grid items-start gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_auto]">
              <div class="flex flex-col gap-1.5">
                <label :for="`svc-${line.key}`" class="text-xs font-medium text-muted">{{ t('bookings.service') }}</label>
                <select
                  :id="`svc-${line.key}`"
                  v-model="line.service_id"
                  class="h-10 w-full rounded-lg border bg-surface px-3 text-sm focus:border-primary focus:outline-none"
                  :class="lineError(index, 'service_id') ? 'border-danger' : 'border-line'"
                  @change="onServiceChange(line)"
                >
                  <option :value="null" disabled>{{ t('bookings.choose_service') }}</option>
                  <optgroup v-for="group in serviceGroups" :key="group.label" :label="group.label">
                    <option v-for="service in group.services" :key="service.id" :value="service.id">{{ local(service) }}</option>
                  </optgroup>
                </select>
                <p v-if="lineError(index, 'service_id')" class="text-xs text-danger">{{ lineError(index, 'service_id') }}</p>
              </div>

              <div class="flex flex-col gap-1.5">
                <label :for="`staff-${line.key}`" class="text-xs font-medium text-muted">{{ t('bookings.staff') }}</label>
                <select
                  :id="`staff-${line.key}`"
                  v-model="line.staff_member_id"
                  class="h-10 w-full rounded-lg border bg-surface px-3 text-sm focus:border-primary focus:outline-none"
                  :class="lineError(index, 'staff_member_id') ? 'border-danger' : 'border-line'"
                >
                  <option v-for="option in staffOptions(line)" :key="String(option.value)" :value="option.value">{{ option.label }}</option>
                </select>
              </div>

              <div v-if="!isWalkIn" class="flex flex-col gap-1.5">
                <label :for="`time-${line.key}`" class="text-xs font-medium text-muted">{{ t('bookings.time') }}</label>
                <select
                  :id="`time-${line.key}`"
                  v-model="line.start"
                  dir="ltr"
                  class="h-10 w-full rounded-lg border bg-surface px-3 text-sm focus:border-primary focus:outline-none"
                  :class="lineError(index, 'start') ? 'border-danger' : 'border-line'"
                >
                  <option
                    v-for="option in timeOptions(line, index)"
                    :key="String(option.value)"
                    :value="option.value"
                    :disabled="(index === 0 && option.value === null) || option.disabled"
                  >
                    {{ option.label }}
                  </option>
                </select>
              </div>
              <div v-else class="hidden sm:block" />

              <button
                type="button"
                class="mt-6 grid size-10 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger disabled:invisible"
                :disabled="form.lines.length === 1"
                :aria-label="t('common.delete')"
                @click="form.lines.splice(index, 1)"
              >
                <Trash2 class="size-4" />
              </button>
            </div>

            <p v-if="lineError(index, 'staff_member_id') || lineError(index, 'start')" class="mt-2 text-xs text-danger" role="alert">
              {{ lineError(index, 'staff_member_id') || lineError(index, 'start') }}
            </p>

            <div v-if="line.service_id" class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span v-if="!isWalkIn && timeline[index]?.start != null" dir="ltr"
                >{{ hhmm(timeline[index]!.start) }} – {{ hhmm(timeline[index]!.end) }}</span
              >
              <span>{{ formatDuration(timeline[index]?.minutes ?? 0, t) }}</span>
              <span>{{ format.money(serviceById.get(line.service_id)?.price ?? 0) }}</span>
              <label v-if="line.staff_member_id" class="ms-auto inline-flex cursor-pointer items-center gap-1.5">
                <input v-model="line.staff_requested" type="checkbox" class="size-3.5 accent-primary" />
                <Heart class="size-3.5" :class="line.staff_requested ? 'fill-brand text-brand' : ''" />
                {{ t('bookings.requested', { name: local(staffById.get(line.staff_member_id) ?? { name_en: '', name_ar: null }) }) }}
              </label>
            </div>
          </div>
        </div>
        <button
          v-if="form.lines.length < 10"
          type="button"
          class="mt-3 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
          @click="form.lines.push(blankLine())"
        >
          <Plus class="size-4" /> {{ t('bookings.add_service') }}
        </button>
      </div>

      <AppTextarea v-model="form.notes" :label="t('bookings.notes')" :rows="2" :error="errors.notes" />
      <AppCheckbox
        v-if="isWalkIn && !editing"
        v-model="form.startNow"
        :label="t('bookings.start_now')"
        :description="t('bookings.start_now_hint')"
      />

      <p v-if="generalError" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ generalError }}</p>
    </form>

    <template #footer>
      <div class="me-auto self-center text-sm text-muted">
        {{ t('bookings.total') }}: <span class="font-semibold text-ink">{{ format.money(total) }}</span>
      </div>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="appointment-form" :loading="saving">
        {{ editing ? t('common.save') : isWalkIn ? t('bookings.add_to_queue') : t('bookings.book') }}
      </AppButton>
    </template>
  </AppDialog>
</template>
