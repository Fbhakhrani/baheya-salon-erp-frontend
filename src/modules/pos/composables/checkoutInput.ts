import type { NewClient, PickedClient } from '@/modules/bookings/types'
import type { CheckoutInput } from '@/modules/pos/api'
import type { CartState } from '@/modules/pos/cart'

/** Who the sale is for: a client, a new client, or a walk-in guest; and its note. */
export interface SaleParty {
  client: PickedClient | null
  newClient: NewClient | null
  guestName: string | null
  notes: string
}

/** The cart as the server takes it, for the quote and for checkout. */
export function checkoutInput(sale: SaleParty & { branchId: string | null; cart: CartState }): Omit<CheckoutInput, 'payments'> {
  return {
    branch_id: sale.branchId ?? '',
    ...(sale.client
      ? { client_id: sale.client.id }
      : sale.newClient
        ? {
            client: {
              first_name: sale.newClient.first_name,
              last_name: sale.newClient.last_name || null,
              mobile: sale.newClient.mobile,
            },
          }
        : { guest_name: sale.guestName || null }),
    notes: sale.notes || null,
    ...(sale.cart.discountMode === 'percent' ? { discount_percent: sale.cart.discount || 0 } : { discount: sale.cart.discount || 0 }),
    ...(sale.cart.voucher ? { voucher_code: sale.cart.voucher } : {}),
    lines: sale.cart.lines.map((l) => ({
      kind: l.kind,
      ...(l.appointmentLineId ? { appointment_line_id: l.appointmentLineId } : {}),
      ...(l.serviceId ? { service_id: l.serviceId } : {}),
      ...(l.productId ? { product_id: l.productId, quantity: l.quantity } : {}),
      ...(l.packageId ? { package_id: l.packageId } : {}),
      ...(l.bundleId ? { bundle_id: l.bundleId, bundle_key: l.bundleKey } : {}),
      ...(l.kind === 'wallet_topup' ? { amount: l.unitPrice } : {}),
      ...(l.giftCardItemId ? { gift_card_item_id: l.giftCardItemId } : {}),
      ...(l.clientPackageItemId ? { client_package_item_id: l.clientPackageItemId } : {}),
      ...(l.kind === 'gift_card' && l.gift
        ? {
            gift_type: l.gift.type,
            ...(l.gift.type === 'value'
              ? { amount: l.gift.amount }
              : { services: (l.gift.services ?? []).map((g) => ({ service_id: g.service_id, quantity: g.quantity })) }),
            recipient_name: l.gift.recipient_name,
            recipient_mobile: l.gift.recipient_mobile,
            message: l.gift.message,
            expires_on: l.gift.expires_on,
          }
        : {}),
      staff_member_id: l.appointmentLineId ? null : l.staffId,
      ...(l.booking ? { booking: { date: l.booking.date, time: l.booking.time } } : {}),
      ...(l.kind === 'service' && !l.appointmentLineId && l.staffId ? { staff_requested: l.staffRequested ?? true } : {}),
      ...(l.discountMode === 'percent' ? { discount_percent: l.discount || 0 } : { discount: l.discount || 0 }),
    })),
  }
}
