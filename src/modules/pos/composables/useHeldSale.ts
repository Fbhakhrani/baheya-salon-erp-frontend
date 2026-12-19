import { useIntervalFn, watchDebounced } from '@vueuse/core'
import { computed, nextTick, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave } from 'vue-router'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import { posApi } from '@/modules/pos/api'
import type { CartState, useCart } from '@/modules/pos/cart'
import type { GiftCard } from '@/types/api'

/** Everything on the till that makes up the sale, besides the cart. */
export interface SaleFields {
  client: Ref<PickedClient | null>
  newClient: Ref<NewClient | null>
  guestName: Ref<string | null>
  notes: Ref<string>
  giftCards: Ref<GiftCard[]>
  bookingMode: Ref<'appointment' | 'walk_in'>
}

const newId = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
        (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16),
      )

/**
 * Unfinished sales: the cart is saved on the server as it is built (and at once on leaving the
 * page), so a sale survives leaving the till and any cashier of the branch can pick it up. The
 * cashier's own last sale comes back when she opens the till again.
 */
export function useHeldSale(
  cart: ReturnType<typeof useCart>,
  branchId: Ref<string | null>,
  fields: SaleFields,
  total: () => number,
  hooks: { reset: () => void; resumed: () => Promise<void> },
) {
  const { t, locale } = useI18n()
  const toast = useToast()
  const session = useSession()
  const { client, newClient, guestName, notes, giftCards, bookingMode } = fields

  const draftId = ref<string>(newId())
  /** Saved on the server at least once (so emptying it must be saved too). */
  let savedOnce = false
  let restoring = false

  const draftKey = computed(() => `pos.draft.${session.user?.id ?? ''}.${branchId.value ?? ''}`)
  const remember = (id: string | null) => {
    try {
      if (id) localStorage.setItem(draftKey.value, id)
      else localStorage.removeItem(draftKey.value)
    } catch {
      /* storage unavailable: the server copy is still listed under unfinished sales */
    }
  }

  /** What is needed to put the sale back as it was. */
  function snapshot(): Record<string, unknown> {
    return {
      cart: JSON.parse(JSON.stringify(cart.state)) as CartState,
      client: client.value,
      newClient: newClient.value,
      guestName: guestName.value,
      notes: notes.value,
      giftCards: giftCards.value,
      bookingMode: bookingMode.value,
    }
  }

  const label = () =>
    client.value
      ? (locale.value === 'ar' && client.value.full_name_ar) || client.value.full_name
      : newClient.value?.first_name
        ? `${newClient.value.first_name} ${newClient.value.last_name ?? ''}`.trim()
        : guestName.value || null

  async function save(): Promise<void> {
    if (restoring || !branchId.value) return
    const items = cart.state.lines.length
    if (!items && !savedOnce) return
    try {
      await posApi.saveDraft(draftId.value, branchId.value, {
        client_id: client.value?.id ?? null,
        label: label(),
        items,
        total: total(),
        payload: snapshot(),
      })
      savedOnce = true
      remember(items ? draftId.value : null)
    } catch {
      /* saving again at the next change */
    }
  }
  watchDebounced(
    () => JSON.stringify([snapshot(), total()]),
    () => void save(),
    { debounce: 800 },
  )
  onBeforeRouteLeave(async () => {
    await save()
  })

  /** A fresh, empty sale. The one before stays saved, unless it was paid or discarded. */
  function reset(): void {
    restoring = true
    cart.clear()
    client.value = null
    newClient.value = null
    guestName.value = null
    notes.value = ''
    giftCards.value = []
    hooks.reset()
    draftId.value = newId()
    savedOnce = false
    remember(null)
    void nextTick(() => (restoring = false))
  }

  /** Puts a saved sale back on the till, and holds its booked times again. */
  async function resume(id: string, announce = true): Promise<boolean> {
    try {
      const draft = await posApi.draft(id)
      if (!draft.items || draft.branch_id !== branchId.value) return false
      const p = draft.payload
      restoring = true
      cart.restore(p.cart as CartState)
      client.value = (p.client as PickedClient | null) ?? null
      newClient.value = (p.newClient as NewClient | null) ?? null
      guestName.value = (p.guestName as string | null) ?? null
      notes.value = (p.notes as string) ?? ''
      giftCards.value = (p.giftCards as GiftCard[]) ?? []
      bookingMode.value = (p.bookingMode as 'appointment' | 'walk_in') ?? 'appointment'
      draftId.value = id
      savedOnce = true
      remember(id)
      await nextTick()
      restoring = false
      await hooks.resumed()
      if (announce) toast.success(t('pos.drafts.restored', { name: label() ?? t('pos.drafts.no_client') }))
      return true
    } catch {
      restoring = false
      return false
    }
  }

  /** On opening the till: the sale this cashier left unfinished here, if any. */
  async function resumeLast(): Promise<void> {
    let id: string | null = null
    try {
      id = localStorage.getItem(draftKey.value)
    } catch {
      id = null
    }
    if (id && !(await resume(id))) remember(null)
  }

  /** Another sale: this one stays under unfinished sales. */
  async function park(): Promise<void> {
    await save()
    reset()
    toast.success(t('pos.drafts.parked'))
  }

  /** Throws the sale away: its saved copy and held times go. */
  async function discard(): Promise<void> {
    const id = draftId.value
    reset()
    try {
      await posApi.removeDraft(id)
    } catch {
      /* already gone */
    }
  }

  // The list of unfinished sales, and how many there are besides this one.
  const listOpen = ref(false)
  function openList(): void {
    if (branchId.value) listOpen.value = true
  }
  async function pick(id: string): Promise<void> {
    await save()
    listOpen.value = false
    reset()
    await resume(id)
  }
  const others = ref(0)
  async function countOthers(): Promise<void> {
    if (!branchId.value) return
    try {
      others.value = (await posApi.drafts(branchId.value, { except: draftId.value, per_page: 1 })).meta.all
    } catch {
      others.value = 0
    }
  }
  watch([branchId, draftId, listOpen], () => void countOthers())
  useIntervalFn(() => void countOthers(), 60_000)

  return { draftId, save, reset, resumeLast, park, discard, listOpen, openList, pick, others, countOthers }
}
