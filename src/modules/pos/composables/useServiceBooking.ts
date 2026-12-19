import { computed, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocalName } from '@/composables/useLocalName'
import { dayTitle } from '@/modules/bookings/time'
import type { useCart } from '@/modules/pos/cart'
import type { BookingPick } from '@/modules/pos/components/ServiceBooking.vue'
import type { PosCatalog } from '@/types/api'

/**
 * Booking services at the till, as on the Macros POS. An appointment takes a day, time and
 * beautician; a walk-in joins the queue, the beautician optional. A bundle's sessions are booked
 * one after another. Each booked time is held, so no one else takes it while the sale is open.
 */
export function useServiceBooking(
  cart: ReturnType<typeof useCart>,
  catalog: Ref<PosCatalog | null>,
  /** Holds a line's booked time; undoes the change if it is taken. */
  hold: (key: number, undo: () => void) => Promise<unknown>,
) {
  const { locale } = useI18n()
  const local = useLocalName()

  /** Appointment: a day, time and beautician; walk-in: the queue, the beautician optional. */
  const bookingMode = ref<'appointment' | 'walk_in'>('appointment')
  const bookingOrder = ref<'staff_first' | 'time_first'>('staff_first')
  const chooseBeautician = ref(false)
  const booking = ref<{ service: PosCatalog['services'][number]; lineKey: number | null; walkIn: boolean } | null>(null)
  const bookingOpen = computed({
    get: () => booking.value !== null,
    set: (v: boolean) => {
      if (!v) booking.value = null
    },
  })

  /** Other bookings in the cart, so the same beautician is not booked twice. */
  const takenTimes = computed(() =>
    cart.state.lines
      .filter((l) => l.booking && l.staffId && l.key !== booking.value?.lineKey)
      .map((l) => ({ staffId: l.staffId!, startsAt: l.booking!.startsAt, endsAt: l.booking!.endsAt })),
  )
  const editingLine = computed(() => cart.state.lines.find((l) => l.key === booking.value?.lineKey) ?? null)

  function onBooked(pick: BookingPick): void {
    const service = booking.value?.service
    if (!service) return
    const line = editingLine.value
    if (line) {
      const before = { staffId: line.staffId, requested: line.staffRequested, booking: line.booking }
      line.staffId = pick.staffId
      line.staffRequested = pick.requested
      line.booking = pick.booking
      line.holdLost = false
      void hold(line.key, () => {
        line.staffId = before.staffId
        line.staffRequested = before.requested
        line.booking = before.booking
      })
      if (line.bundleKey) {
        const key = line.bundleKey
        booking.value = null
        setTimeout(() => nextBundleSession(key), 0)
      }
      return
    }
    cart.add({
      kind: 'service',
      name_en: service.name_en,
      name_ar: service.name_ar,
      unitPrice: Number(service.price),
      staffId: pick.staffId,
      staffIds: service.staff_ids,
      serviceId: service.id,
      staffRequested: pick.requested,
      booking: pick.booking,
    })
    const added = cart.state.lines[cart.state.lines.length - 1]
    if (added?.booking) void hold(added.key, () => cart.remove(added.key))
  }

  function editBooking(key: number, walkIn?: boolean): void {
    const line = cart.state.lines.find((l) => l.key === key)
    const service = catalog.value?.services.find((s) => s.id === line?.serviceId)
    if (line && service) booking.value = { service, lineKey: key, walkIn: walkIn ?? !line.booking }
  }

  const bookingLabel = (l: { booking?: { date: string; time: string }; staffId: string | null }) =>
    l.booking ? `${dayTitle(l.booking.date, locale.value)} · ${l.booking.time}${l.staffId ? ` · ${staffName(l.staffId)}` : ''}` : ''
  const staffName = (id: string) => {
    const s = catalog.value?.staff.find((m) => m.id === id)
    return s ? local(s) : ''
  }

  function addService(s: PosCatalog['services'][number]): void {
    if (bookingMode.value === 'appointment' || chooseBeautician.value) {
      booking.value = { service: s, lineKey: null, walkIn: bookingMode.value === 'walk_in' }
      return
    }
    cart.add({
      kind: 'service',
      name_en: s.name_en,
      name_ar: s.name_ar,
      unitPrice: Number(s.price),
      staffId: null,
      staffIds: s.staff_ids,
      serviceId: s.id,
    })
  }

  /** The next session of a bundle still without its time (or beautician): choose it. */
  function nextBundleSession(bundleKey: string): void {
    const appointment = bookingMode.value === 'appointment'
    const next = cart.state.lines.find(
      (l) => l.bundleKey === bundleKey && l.kind === 'service' && !l.appointmentLineId && (appointment ? !l.booking : !l.staffId),
    )
    if (next) editBooking(next.key, !appointment)
  }

  return {
    bookingMode,
    bookingOrder,
    chooseBeautician,
    booking,
    bookingOpen,
    takenTimes,
    editingLine,
    onBooked,
    editBooking,
    bookingLabel,
    staffName,
    addService,
    nextBundleSession,
  }
}
