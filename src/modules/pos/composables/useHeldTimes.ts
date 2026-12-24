import { useIntervalFn } from '@vueuse/core'
import { ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { posApi } from '@/modules/pos/api'
import { overCapacityHeader, type useCart } from '@/modules/pos/cart'

/**
 * Held times: a booked time in the cart is held, so other tills see it taken. A booked line taken
 * out lets its time go; while the till is open its holds are renewed.
 */
export function useHeldTimes(
  cart: ReturnType<typeof useCart>,
  draftId: Ref<string>,
  branchId: Ref<string | null>,
  durationOf: (serviceId?: string) => number | null,
) {
  const { t } = useI18n()
  const toast = useToast()

  /** Cart lines whose time is held. */
  const heldKeys = ref(new Set<number>())

  /** Holds a line's booked time; if it is taken, says so and undoes the booking. */
  async function hold(key: number, undo: () => void): Promise<boolean> {
    const line = cart.state.lines.find((l) => l.key === key)
    if (!line?.booking || !line.staffId || !line.serviceId || !branchId.value) return true
    try {
      await posApi.hold(
        {
          branch_id: branchId.value,
          draft_id: draftId.value,
          line_key: key,
          service_id: line.serviceId,
          staff_member_id: line.staffId,
          date: line.booking.date,
          time: line.booking.time,
          duration_minutes: durationOf(line.serviceId),
        },
        overCapacityHeader([line]),
      )
      heldKeys.value = new Set([...heldKeys.value, key])
      return true
    } catch (e) {
      const invalid = validationErrors(e)
      toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
      undo()
      return false
    }
  }

  /** After resuming: keep the times still held, hold the others again, flag those now taken. */
  async function rehold(): Promise<void> {
    const still = new Set((await posApi.renewHolds(draftId.value).catch(() => [])).map((h) => h.line_key))
    heldKeys.value = still
    for (const line of cart.state.lines.filter((l) => l.booking && l.staffId && !still.has(l.key))) {
      const ok = await hold(line.key, () => (line.holdLost = true))
      if (ok) line.holdLost = false
    }
  }

  /** A new sale holds nothing yet. */
  function forget(): void {
    heldKeys.value = new Set()
  }

  watch(
    () => cart.state.lines.filter((l) => l.booking).map((l) => l.key),
    (now, before) => {
      for (const key of before ?? []) {
        if (!now.includes(key) && heldKeys.value.has(key)) {
          void posApi.releaseHold(draftId.value, key).catch(() => undefined)
          const next = new Set(heldKeys.value)
          next.delete(key)
          heldKeys.value = next
        }
      }
    },
  )
  useIntervalFn(() => {
    if (heldKeys.value.size) void posApi.renewHolds(draftId.value).catch(() => undefined)
  }, 5 * 60_000)

  return { heldKeys, hold, rehold, forget }
}
