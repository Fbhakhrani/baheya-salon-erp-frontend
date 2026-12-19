import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { useLocalName } from '@/composables/useLocalName'
import type { GiftSpec, useCart } from '@/modules/pos/cart'
import type { GiftCard, PosCatalog } from '@/types/api'

/**
 * Gift cards in the cart: selling one, and paying for a service with a session from a gift of
 * services (at the price it was bought at), or taking that session off again.
 */
export function useGiftCardLines(cart: ReturnType<typeof useCart>, services: () => PosCatalog['services']) {
  const { t } = useI18n()
  const format = useFormat()
  const local = useLocalName()

  function addGift(spec: GiftSpec, price: number): void {
    const what = spec.type === 'value' ? format.money(price) : (spec.services ?? []).map((s) => `${local(s)} ×${s.quantity}`).join(', ')
    cart.add({
      kind: 'gift_card',
      name_en: 'Gift card',
      name_ar: 'بطاقة هدية',
      unitPrice: price,
      staffId: null,
      staffIds: [],
      gift: spec,
      note: [what, spec.recipient_name ? t('gift.for', { name: spec.recipient_name }) : ''].filter(Boolean).join(' · '),
    })
  }

  /** Sessions of each gift item already in the cart. */
  const usedGiftItems = computed(() => {
    const used: Record<string, number> = {}
    for (const l of cart.state.lines) if (l.giftCardItemId) used[l.giftCardItemId] = (used[l.giftCardItemId] ?? 0) + 1
    return used
  })

  /** A session from a gift of services: it pays for a matching service in the cart, or adds one. */
  function useGiftItem(card: GiftCard, item: NonNullable<GiftCard['items']>[number]): void {
    const target = cart.state.lines.find(
      (l) => l.kind === 'service' && !l.giftCardItemId && (l.serviceId === item.service_id || l.bookedServiceId === item.service_id),
    )
    if (target) {
      target.giftCardItemId = item.id
      target.giftCode = card.code
      target.unitPrice = Number(item.unit_price)
      return
    }
    const service = services().find((s) => s.id === item.service_id)
    cart.add({
      kind: 'service',
      name_en: item.service?.name_en ?? service?.name_en ?? '',
      name_ar: item.service?.name_ar ?? service?.name_ar ?? null,
      unitPrice: Number(item.unit_price),
      staffId: null,
      staffIds: service?.staff_ids ?? [],
      serviceId: item.service_id,
      giftCardItemId: item.id,
      giftCode: card.code,
    })
  }

  function releaseGift(key: number): void {
    const line = cart.state.lines.find((l) => l.key === key)
    if (!line) return
    delete line.giftCardItemId
    delete line.giftCode
    const service = services().find((s) => s.id === (line.serviceId ?? line.bookedServiceId))
    if (service && !line.appointmentLineId) line.unitPrice = Number(service.price)
    else if (line.bookedPrice !== undefined) line.unitPrice = line.bookedPrice
  }

  return { addGift, usedGiftItems, useGiftItem, releaseGift }
}
