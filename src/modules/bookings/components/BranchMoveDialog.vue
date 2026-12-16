<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useToast } from '@/composables/useToast'
import { bookingsApi } from '@/modules/bookings/api'
import { clock, dayTitle } from '@/modules/bookings/time'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import ServiceBooking, { type BookingPick } from '@/modules/pos/components/ServiceBooking.vue'
import type { Appointment, AppointmentLine, StaffRef } from '@/types/api'

const open = defineModel<boolean>('open', { required: true })
/**
 * Sends one booked service to another branch: choose the service (when the booking has
 * several) and the branch, then the day, time and staff member there. The other services
 * stay where they are.
 */
const props = defineProps<{
  visit: Pick<Appointment, 'id' | 'branch_id' | 'date' | 'invoice_id'> & { lines?: AppointmentLine[] }
  lineId?: string | null
}>()
const emit = defineEmits<{ moved: [appointment: Appointment] }>()
const { t, locale } = useI18n()
const toast = useToast()
const { branches, load: loadBranches } = useBookingBranch()

const chosenLine = ref<string | null>(null)
const toBranch = ref<string | null>(null)
const checking = ref(false)
const error = ref('')
const picker = ref(false)
const staff = ref<StaffRef[]>([])

const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const lines = computed(() => props.visit.lines ?? [])
const line = computed(() => lines.value.find((l) => l.id === chosenLine.value) ?? null)
const others = computed(() => branches.value.filter((b) => b.id !== props.visit.branch_id && b.is_active !== false))
const fromZone = computed(() => branches.value.find((b) => b.id === props.visit.branch_id)?.timezone ?? 'Asia/Riyadh')
const target = computed(() => branches.value.find((b) => b.id === toBranch.value) ?? null)
const service = computed(() =>
  line.value ? { ...line.value.service, duration_minutes: line.value.duration_minutes, staff_ids: staff.value.map((s) => s.id) } : null,
)

watch(
  open,
  async (isOpen) => {
    if (!isOpen || picker.value) return
    await loadBranches()
    error.value = ''
    if (!lines.value.some((l) => l.id === chosenLine.value)) chosenLine.value = props.lineId ?? lines.value[0]?.id ?? null
    if (!toBranch.value) toBranch.value = others.value.length === 1 ? (others.value[0]?.id ?? null) : null
  },
  { immediate: true },
)
watch(
  () => [props.visit.id, props.lineId],
  () => {
    chosenLine.value = props.lineId ?? lines.value[0]?.id ?? null
    toBranch.value = null
  },
)

/** Who does the service at the new branch; then the day and time. */
async function next(): Promise<void> {
  if (!line.value || !target.value) return
  checking.value = true
  error.value = ''
  try {
    const who = await bookingsApi.availability({ branch_id: target.value.id, date: props.visit.date, service_id: line.value.service.id })
    if (!who.staff.length) {
      error.value = t('bookings.branch_move.no_one', { service: local(line.value.service), branch: local(target.value) })
      return
    }
    staff.value = who.staff
    open.value = false
    picker.value = true
  } catch (e) {
    showError(e)
  } finally {
    checking.value = false
  }
}

function showError(e: unknown): void {
  const invalid = validationErrors(e)
  error.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
}

async function picked(pick: BookingPick): Promise<void> {
  if (!line.value || !target.value || !pick.booking) return
  try {
    const moved = await bookingsApi.moveToBranch(props.visit.id, {
      line_id: line.value.id,
      branch_id: target.value.id,
      date: pick.booking.date,
      start: pick.booking.time,
      staff_member_id: pick.staffId,
    })
    toast.success(
      t('bookings.branch_move.done', {
        service: local(line.value.service),
        branch: local(target.value),
        day: dayTitle(pick.booking.date, locale.value),
        time: pick.booking.time,
      }),
    )
    emit('moved', moved)
  } catch (e) {
    // Back to the first step, with the reason.
    showError(e)
    open.value = true
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('bookings.branch_move.title')">
    <div class="flex flex-col gap-4">
      <fieldset v-if="lines.length > 1">
        <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('bookings.branch_move.which_service') }}</legend>
        <label
          v-for="l in lines"
          :key="l.id"
          class="mb-1.5 flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-sm"
          :class="chosenLine === l.id ? 'border-primary bg-primary-soft' : 'border-line'"
        >
          <input v-model="chosenLine" type="radio" :value="l.id" class="accent-primary" />
          <span class="min-w-0 flex-1">
            <span class="block font-medium text-ink">{{ local(l.service) }}</span>
            <span class="text-xs text-muted"
              ><span dir="ltr">{{ clock(l.starts_at, fromZone) }}</span> <template v-if="l.staff"> · {{ local(l.staff) }}</template></span
            >
          </span>
        </label>
        <p class="text-xs text-muted">{{ t('bookings.branch_move.others_stay') }}</p>
      </fieldset>

      <fieldset>
        <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('bookings.branch_move.to_branch') }}</legend>
        <p v-if="!others.length" class="text-sm text-muted">{{ t('bookings.branch_move.no_branches') }}</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <button
            v-for="b in others"
            :key="b.id"
            type="button"
            class="rounded-lg border p-3 text-start text-sm"
            :class="toBranch === b.id ? 'border-primary bg-primary-soft font-medium' : 'border-line hover:border-line-strong'"
            :aria-pressed="toBranch === b.id"
            @click="toBranch = b.id"
          >
            {{ local({ name_en: b.name_en, name_ar: b.name_ar }) }}
          </button>
        </div>
      </fieldset>

      <p v-if="visit.invoice_id" class="rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted">
        {{ t('bookings.branch_move.paid_hint') }}
      </p>
      <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :icon="ArrowRight" :loading="checking" :disabled="!line || !target" @click="next">{{
        t('bookings.branch_move.choose_time')
      }}</AppButton>
    </template>
  </AppDialog>

  <ServiceBooking
    v-if="target"
    v-model:open="picker"
    :service="service"
    :staff="staff"
    :branch-id="target.id"
    :timezone="target.timezone"
    order="time_first"
    :walk-in="false"
    :taken="[]"
    :initial="{ staffId: null, date: visit.date }"
    @pick="picked"
  />
</template>
