import { computed, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import type { PickedClient } from '@/modules/bookings/types'
import { posApi } from '@/modules/pos/api'
import { overCapacityHeader, type useCart } from '@/modules/pos/cart'
import type { PosClient } from '@/types/api'

/**
 * Reserving the cart's bookings without paying: they are held until the end of the day. Only a
 * cart of booked services for a known client can be reserved; a bundle is paid for whole.
 */
export function useReserve(
  cart: ReturnType<typeof useCart>,
  sale: {
    branchId: Ref<string | null>
    draftId: Ref<string | null>
    client: Ref<PickedClient | null>
    clientInfo: Ref<PosClient | null>
    notes: Ref<string>
    reset: () => void
  },
) {
  const { t } = useI18n()
  const toast = useToast()
  const session = useSession()
  const { branchId, draftId, client, clientInfo, notes } = sale
  const resetSale = () => sale.reset()

  const canReserve = computed(
    () =>
      !!client.value &&
      session.can('bookings.manage') &&
      cart.state.lines.length > 0 &&
      // A bundle is paid for whole at once, so a cart with one is not booked without paying.
      cart.state.lines.every((l) => l.kind === 'service' && l.booking && l.staffId && !l.appointmentLineId && !l.bundleKey),
  )
  const reserving = ref(false)

  async function reserve(): Promise<void> {
    if (!client.value || !branchId.value) return
    reserving.value = true
    try {
      const visits = await posApi.reserve(
        {
          branch_id: branchId.value,
          draft_id: draftId.value,
          client_id: client.value.id,
          notes: notes.value || null,
          lines: cart.state.lines.map((l) => ({
            service_id: l.serviceId!,
            staff_member_id: l.staffId!,
            staff_requested: l.staffRequested ?? true,
            booking: { date: l.booking!.date, time: l.booking!.time },
          })),
        },
        overCapacityHeader(cart.state.lines),
      )
      toast.success(t('pos.booking.reserved', { codes: visits.map((v) => v.code).join(', ') }))
      const kept = client.value
      resetSale()
      client.value = kept
      clientInfo.value = await posApi.client(kept.id, branchId.value)
    } catch (e) {
      const invalid = validationErrors(e)
      toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
    } finally {
      reserving.value = false
    }
  }

  return { canReserve, reserving, reserve }
}
