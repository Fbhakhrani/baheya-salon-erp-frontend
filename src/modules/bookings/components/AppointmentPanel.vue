<script setup lang="ts">
import ChatterButton from '@/modules/chatter/ChatterButton.vue'
import { onKeyStroke } from '@vueuse/core'
import { AlertTriangle, Building2, CalendarClock, CreditCard, Heart, MessageCircle, Pencil, Phone, Receipt, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useSettings } from '@/modules/settings/store'
import { bookingsApi } from '@/modules/bookings/api'
import BranchMoveDialog from '@/modules/bookings/components/BranchMoveDialog.vue'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { statusActions, statusTone } from '@/modules/bookings/status'
import { clock, dayTitle, hijriTitle } from '@/modules/bookings/time'
import type { Appointment, AppointmentStatus, BookingOptions } from '@/types/api'

/**
 * A visit at a glance on the side of the calendar or queue: client, services, and the next
 * steps (confirm, check in, start, finish, cancel, no-show).
 */
const props = defineProps<{ appointmentId: string | null; timezone: string }>()
const emit = defineEmits<{ close: []; changed: [appointment: Appointment]; edit: [appointment: Appointment] }>()

const { t, locale } = useI18n()
const session = useSession()
const toast = useToast()
const format = useFormat()

const appointment = ref<Appointment | null>(null)
const loading = ref(false)
const busy = ref<AppointmentStatus | null>(null)
const cancelling = ref(false)
const reason = ref('')
const error = ref('')
const options = ref<BookingOptions | null>(null)
const startStaff = ref<(string | null)[]>([])

async function load(id: string): Promise<void> {
  loading.value = true
  error.value = ''
  cancelling.value = false
  try {
    appointment.value = await bookingsApi.get(id)
    if (appointment.value.status === 'waiting') {
      options.value = await bookingsApi.options(appointment.value.branch_id)
      startStaff.value = (appointment.value.lines ?? []).map((l) => l.staff?.id ?? null)
    }
  } finally {
    loading.value = false
  }
}

watch(
  () => props.appointmentId,
  (id) => {
    appointment.value = null
    if (id) void load(id)
  },
  { immediate: true },
)

onKeyStroke('Escape', () => {
  if (props.appointmentId) emit('close')
})

const canManage = computed(() => session.can('bookings.manage'))
const { branches, load: loadBranches } = useBookingBranch()
void loadBranches()
/** Booked services that have not started can go to another branch, one at a time. */
const canMoveBranch = computed(
  () =>
    !!appointment.value &&
    branches.value.length > 1 &&
    appointment.value.source !== 'walk_in' &&
    ['booked', 'confirmed'].includes(appointment.value.status),
)
const branchOpen = ref(false)
function movedBranch(moved: Appointment): void {
  branchOpen.value = false
  emit('changed', moved)
  if (props.appointmentId) void load(props.appointmentId)
}
const settings = useSettings()
void settings.load()
/** Unpaid visits are paid at the POS before their service starts (when the business works so). */
const mustPay = computed(() => {
  const a = appointment.value
  return !!a && !a.invoice_id && ['waiting', 'booked', 'confirmed', 'arrived'].includes(a.status)
})
const actions = computed(() =>
  statusActions.filter(
    (s) => appointment.value?.next_statuses.includes(s) && !(s === 'in_service' && mustPay.value && settings.values?.pay_before_start),
  ),
)
const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const clientName = computed(() => {
  const a = appointment.value
  if (!a) return ''
  if (a.client) return (locale.value === 'ar' && a.client.full_name_ar) || a.client.full_name
  return a.guest_name || t('bookings.walk_in_guest')
})
const whatsapp = computed(() => (appointment.value?.client ? `https://wa.me/${appointment.value.client.mobile.replace(/\D/g, '')}` : null))

function staffChoices(serviceId: string): { value: string | null; label: string }[] {
  const service = options.value?.services.find((s) => s.id === serviceId)
  const able = (options.value?.staff ?? []).filter((s) => !service || service.staff_ids.includes(s.id))
  return [{ value: null, label: t('bookings.first_free') }, ...able.map((s) => ({ value: s.id, label: local(s) }))]
}

async function step(status: AppointmentStatus): Promise<void> {
  const a = appointment.value
  if (!a) return
  if (status === 'cancelled' && !cancelling.value) {
    cancelling.value = true
    return
  }
  busy.value = status
  error.value = ''
  try {
    const updated = await bookingsApi.setStatus(a.id, status, {
      ...(status === 'cancelled' ? { reason: reason.value || null } : {}),
      ...(status === 'in_service' && a.status === 'waiting' ? { staff: startStaff.value } : {}),
    })
    appointment.value = updated
    cancelling.value = false
    reason.value = ''
    toast.success(t(`bookings.done.${status}`))
    emit('changed', updated)
  } catch (e) {
    const invalid = validationErrors(e)
    error.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    busy.value = null
  }
}

const stepVariant = (status: AppointmentStatus) =>
  status === 'cancelled' || status === 'no_show'
    ? 'secondary'
    : ['in_service', 'completed', 'arrived'].includes(status)
      ? 'primary'
      : 'secondary'

defineExpose({ reload: () => props.appointmentId && load(props.appointmentId) })
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150"
      enter-from-class="opacity-0"
      leave-active-class="transition duration-100"
      leave-to-class="opacity-0"
    >
      <div v-if="appointmentId" class="fixed inset-0 z-40 bg-ink/20" @mousedown.self="emit('close')">
        <aside
          class="absolute inset-y-0 end-0 flex w-full max-w-md flex-col bg-surface shadow-2xl"
          role="dialog"
          aria-modal="true"
          :aria-label="appointment ? appointment.code : t('bookings.visit')"
        >
          <header class="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div v-if="appointment">
              <div class="flex items-center gap-2">
                <h2 class="text-lg font-semibold text-ink">{{ clientName }}</h2>
                <AppBadge :tone="statusTone[appointment.status]">{{ t(`bookings.statuses.${appointment.status}`) }}</AppBadge>
              </div>
              <p class="mt-0.5 font-mono text-xs text-muted">
                {{ appointment.code }}
                <template v-if="appointment.queue_number"> · {{ t('bookings.queue_no', { number: appointment.queue_number }) }}</template>
              </p>
              <ChatterButton :id="appointment.id" type="appointment" :title="`${appointment.code} · ${clientName}`" label class="mt-2" />
            </div>
            <div v-else class="h-10" />
            <button
              type="button"
              class="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-muted"
              :aria-label="t('common.close')"
              @click="emit('close')"
            >
              <X class="size-4" />
            </button>
          </header>

          <div v-if="loading && !appointment" class="p-5 text-sm text-muted">…</div>
          <div v-else-if="appointment" class="flex-1 overflow-y-auto">
            <!-- Client -->
            <section class="border-b border-line px-5 py-4">
              <template v-if="appointment.client">
                <div class="flex flex-wrap items-center gap-2 text-sm">
                  <RouterLink :to="{ name: 'clients.show', params: { id: appointment.client.id } }" class="text-primary hover:underline">
                    {{ appointment.client.code }}
                  </RouterLink>
                  <a
                    :href="`tel:${appointment.client.mobile}`"
                    class="inline-flex items-center gap-1 text-ink-soft hover:text-ink"
                    dir="ltr"
                  >
                    <Phone class="size-3.5" /> {{ format.phone(appointment.client.mobile) }}
                  </a>
                  <a
                    v-if="whatsapp"
                    :href="whatsapp"
                    target="_blank"
                    rel="noopener"
                    class="inline-flex items-center gap-1 text-success hover:underline"
                  >
                    <MessageCircle class="size-3.5" /> WhatsApp
                  </a>
                </div>
                <p
                  v-if="appointment.client.allergies"
                  class="mt-2 flex items-start gap-1.5 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
                >
                  <AlertTriangle class="mt-0.5 size-4 shrink-0" /> {{ t('bookings.allergies') }}: {{ appointment.client.allergies }}
                </p>
                <p v-if="appointment.client.notes" class="mt-2 text-sm text-muted">{{ appointment.client.notes }}</p>
              </template>
              <p v-else class="text-sm text-muted">{{ t('bookings.no_client_record') }}</p>
            </section>

            <!-- When -->
            <section class="flex items-start gap-3 border-b border-line px-5 py-4 text-sm">
              <CalendarClock class="mt-0.5 size-4 shrink-0 text-subtle" />
              <div>
                <p class="font-medium text-ink">{{ dayTitle(appointment.date, locale) }}</p>
                <p class="text-xs text-muted">{{ hijriTitle(appointment.date, locale) }}</p>
                <p class="mt-1 text-ink-soft" dir="ltr">
                  {{ clock(appointment.starts_at, timezone) }} – {{ clock(appointment.ends_at, timezone) }}
                </p>
                <p class="mt-1 text-xs text-muted">
                  {{ appointment.branch ? local({ name_en: appointment.branch.name_en, name_ar: appointment.branch.name_ar }) : '' }} ·
                  {{ t(`bookings.sources.${appointment.source}`) }}
                </p>
              </div>
            </section>

            <!-- Services -->
            <section class="border-b border-line px-5 py-4">
              <ul class="flex flex-col gap-3">
                <li v-for="(line, index) in appointment.lines" :key="line.id" class="flex items-start gap-3">
                  <span
                    class="mt-1.5 size-2.5 shrink-0 rounded-full"
                    :style="{ background: line.staff?.color ?? line.service.color ?? 'var(--color-line-strong)' }"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-medium text-ink">{{ local(line.service) }}</p>
                    <template v-if="appointment.status === 'waiting' && canManage">
                      <label :for="`start-staff-${line.id}`" class="sr-only">{{ t('bookings.staff') }}</label>
                      <select
                        :id="`start-staff-${line.id}`"
                        v-model="startStaff[index]"
                        class="mt-1 h-8 w-full rounded-lg border border-line bg-surface px-2 text-sm"
                      >
                        <option v-for="option in staffChoices(line.service.id)" :key="String(option.value)" :value="option.value">
                          {{ option.label }}
                        </option>
                      </select>
                    </template>
                    <p v-else class="flex items-center gap-1 text-xs text-muted">
                      <span v-if="appointment.status !== 'waiting'" dir="ltr"
                        >{{ clock(line.starts_at, timezone) }} – {{ clock(line.ends_at, timezone) }} ·</span
                      >
                      {{ line.staff ? local(line.staff) : t('bookings.any_staff') }}
                      <Heart v-if="line.staff_requested" class="size-3 fill-brand text-brand" :aria-label="t('bookings.requested_short')" />
                    </p>
                  </div>
                  <span class="text-sm text-ink-soft">{{ format.money(line.price) }}</span>
                </li>
              </ul>
              <p class="mt-3 flex justify-between border-t border-line pt-3 text-sm">
                <span class="text-muted">{{ t('bookings.total') }}</span><span class="font-semibold">{{
                  format.money(appointment.total)
                }}</span>
              </p>
            </section>

            <section v-if="appointment.invoice_id" class="border-b border-line px-5 py-3 text-sm">
              <RouterLink
                v-if="session.can('sales.view')"
                :to="{ name: 'invoice', params: { id: appointment.invoice_id } }"
                class="inline-flex items-center gap-1.5 text-success hover:underline"
              >
                <Receipt class="size-4" /> {{ t('bookings.paid_see_invoice') }}
              </RouterLink>
              <span v-else class="inline-flex items-center gap-1.5 text-success"><Receipt class="size-4" /> {{ t('bookings.paid') }}</span>
            </section>

            <section v-if="appointment.notes || appointment.cancel_reason" class="border-b border-line px-5 py-4 text-sm">
              <p v-if="appointment.notes" class="whitespace-pre-line text-ink-soft">{{ appointment.notes }}</p>
              <p v-if="appointment.cancel_reason" class="mt-1 text-danger">
                {{ t('bookings.cancel_reason') }}: {{ appointment.cancel_reason }}
              </p>
            </section>

            <section class="px-5 py-4 text-xs text-muted">
              <p v-if="appointment.created_by">{{ t('bookings.created_by', { name: appointment.created_by }) }}</p>
              <p v-if="appointment.arrived_at">{{ t('bookings.arrived_at', { time: clock(appointment.arrived_at, timezone) }) }}</p>
              <p v-if="appointment.started_at">{{ t('bookings.started_at', { time: clock(appointment.started_at, timezone) }) }}</p>
              <p v-if="appointment.completed_at">{{ t('bookings.completed_at', { time: clock(appointment.completed_at, timezone) }) }}</p>
            </section>
          </div>

          <footer
            v-if="appointment && canManage && (actions.length || appointment.editable || canMoveBranch)"
            class="border-t border-line px-5 py-4"
          >
            <div v-if="cancelling" class="mb-3 flex flex-col gap-2">
              <AppInput v-model="reason" :label="t('bookings.cancel_reason')" :placeholder="t('bookings.cancel_reason_hint')" />
              <div class="flex gap-2">
                <AppButton variant="danger" :loading="busy === 'cancelled'" @click="step('cancelled')">{{
                  t('bookings.confirm_cancel')
                }}</AppButton>
                <AppButton variant="ghost" @click="cancelling = false">{{ t('common.back') }}</AppButton>
              </div>
            </div>
            <p v-if="error" class="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ error }}</p>
            <div v-if="!cancelling" class="flex flex-wrap gap-2">
              <AppButton
                v-if="mustPay && session.can('sales.sell')"
                size="sm"
                variant="primary"
                :icon="CreditCard"
                :to="{ name: 'pos', query: { appointment: appointment.id } }"
              >
                {{ t('bookings.take_payment') }}
              </AppButton>
              <AppButton
                v-for="status in actions"
                :key="status"
                size="sm"
                :variant="stepVariant(status)"
                :loading="busy === status"
                :disabled="busy !== null"
                @click="step(status)"
              >
                {{ t(`bookings.actions.${status}`) }}
              </AppButton>
              <AppButton v-if="appointment.editable" size="sm" variant="ghost" :icon="Pencil" @click="emit('edit', appointment)">{{
                t('common.edit')
              }}</AppButton>
              <AppButton v-if="canMoveBranch" size="sm" variant="ghost" :icon="Building2" @click="branchOpen = true">{{
                t('bookings.branch_move.menu')
              }}</AppButton>
            </div>
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
  <BranchMoveDialog v-if="appointment" v-model:open="branchOpen" :visit="appointment" @moved="movedBranch" />
</template>
