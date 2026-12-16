import { http } from '@/app/http'
import type { Appointment, CartQuote, GiftCard, Invoice, PaymentMethod, PosCatalog, PosClient } from '@/types/api'

export interface CheckoutLine {
  kind: 'service' | 'product' | 'wallet_topup' | 'gift_card' | 'package' | 'bundle'
  package_id?: string
  client_package_item_id?: string
  gift_card_item_id?: string
  gift_type?: 'value' | 'services'
  services?: { service_id: string; quantity: number }[]
  recipient_name?: string | null
  recipient_mobile?: string | null
  message?: string | null
  expires_on?: string | null
  service_id?: string
  appointment_line_id?: string
  product_id?: string
  quantity?: number
  amount?: number
  staff_member_id?: string | null
  /** The client asked for this staff member. */
  staff_requested?: boolean
  /** A service booked for a day and time; without it, a service is a walk-in. */
  booking?: { date: string; time: string }
  discount?: number
  discount_percent?: number
}

export interface ReserveInput {
  branch_id: string
  client_id: string
  notes?: string | null
  lines: { service_id: string; staff_member_id: string; staff_requested?: boolean; booking: { date: string; time: string } }[]
}

export interface CheckoutInput {
  branch_id: string
  client_id?: string | null
  client?: { first_name: string; last_name?: string | null; mobile: string } | null
  guest_name?: string | null
  notes?: string | null
  discount?: number
  discount_percent?: number
  voucher_code?: string | null
  keep_change?: boolean
  lines: CheckoutLine[]
  payments: { method: PaymentMethod; amount: number; reference?: string | null; gift_card_code?: string | null }[]
}

export const posApi = {
  async catalog(branchId: string): Promise<PosCatalog> {
    const { data } = await http.get<{ data: PosCatalog }>('/pos/catalog', { params: { branch_id: branchId } })
    return data.data
  },
  async client(clientId: string, branchId: string): Promise<PosClient> {
    const { data } = await http.get<{ data: PosClient }>(`/pos/clients/${clientId}`, { params: { branch_id: branchId } })
    return data.data
  },
  /** Hold the booked services without payment until the end of today. */
  async reserve(input: ReserveInput): Promise<Appointment[]> {
    const { data } = await http.post<{ data: Appointment[] }>('/pos/reserve', input)
    return data.data
  },
  async checkout(input: CheckoutInput): Promise<Invoice> {
    const { data } = await http.post<Invoice>('/invoices', input)
    return data
  },
  /** Prices of the cart with offers, discounts and VAT, as checkout will work them out. */
  async quote(input: Omit<CheckoutInput, 'payments'>, signal?: AbortSignal): Promise<CartQuote> {
    const { data } = await http.post<{ data: CartQuote }>('/pos/quote', input, { signal })
    return data.data
  },
  async invoice(id: string): Promise<Invoice> {
    const { data } = await http.get<Invoice>(`/invoices/${id}`)
    return data
  },
  async giftCard(code: string): Promise<GiftCard> {
    const { data } = await http.get<GiftCard>('/gift-cards/lookup', { params: { code } })
    return data
  },
  async giftCardById(id: string): Promise<GiftCard> {
    const { data } = await http.get<GiftCard>(`/gift-cards/${id}`)
    return data
  },
  async extendGiftCard(id: string, expiresOn: string | null, note: string | null): Promise<GiftCard> {
    const { data } = await http.patch<GiftCard>(`/gift-cards/${id}`, { expires_on: expiresOn, note })
    return data
  },
  /** Refunds the chosen lines and quantities, or everything not refunded yet when none are given. */
  async refund(
    id: string,
    reason: string,
    refundTo: 'original' | 'cash' | 'wallet',
    lines?: { line_id: string; quantity: number }[],
  ): Promise<Invoice> {
    const { data } = await http.post<Invoice>(`/invoices/${id}/refund`, { reason, refund_to: refundTo, lines })
    return data
  },
}
