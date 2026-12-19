import type { Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { clock } from '@/modules/bookings/time'
import type { useCart } from '@/modules/pos/cart'
import type { Appointment, PosCatalog } from '@/types/api'

/** Products, a client's booked visits and wallet top-ups, put in the cart. */
export function useCatalogLines(cart: ReturnType<typeof useCart>, timezone: Ref<string>) {
  const { t } = useI18n()

  function addProduct(p: PosCatalog['products'][number]): void {
    cart.add({
      kind: 'product',
      name_en: p.name_en,
      name_ar: p.name_ar,
      unitPrice: Number(p.price),
      staffId: null,
      staffIds: [],
      productId: p.id,
      onHand: Number(p.on_hand),
    })
  }

  function addVisit(visit: Appointment): void {
    for (const line of visit.lines ?? []) {
      if (cart.state.lines.some((l) => l.appointmentLineId === line.id)) continue
      cart.add({
        kind: 'service',
        name_en: line.service.name_en,
        name_ar: line.service.name_ar,
        unitPrice: Number(line.price),
        staffId: line.staff?.id ?? null,
        staffIds: [],
        appointmentLineId: line.id,
        bookedServiceId: line.service.id,
        bookedPrice: Number(line.price),
        note: `${visit.status === 'waiting' ? t('bookings.queue_no', { number: visit.queue_number }) : clock(line.starts_at, timezone.value)} · ${visit.code}`,
      })
    }
  }

  function addTopUp(amount: number): void {
    cart.add({ kind: 'wallet_topup', name_en: 'Wallet top-up', name_ar: 'شحن المحفظة', unitPrice: amount, staffId: null, staffIds: [] })
  }

  return { addProduct, addVisit, addTopUp }
}
