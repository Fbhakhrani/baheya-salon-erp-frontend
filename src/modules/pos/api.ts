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
  draft_id?: string | null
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
  /** The unfinished sale this cart is: removed with its held times once paid. */
  draft_id?: string | null
  keep_change?: boolean
  lines: CheckoutLine[]
  payments: {
    method: PaymentMethod
    amount: number
    reference?: string | null
    gift_card_code?: string | null
    tabby_payment_id?: string | null
  }[]
}

export interface PosDraftRow {
  id: string
  branch_id: string
  client_id: string | null
  label: string | null
  items: number
  total: string
  user: { id: string; name: string } | null
  updated_at: string
  created_at: string | null
  /** When it is removed: 24 hours after it was started. */
  expires_at: string | null
  /** Booked times it still holds. */
  held: number
  summary: string[]
  mobile: string | null
}

export interface PosDraftFilters {
  q?: string
  user_id?: string | null
  age?: 'hour' | 'today' | 'older' | null
  held?: boolean
  sort?: 'newest' | 'oldest' | 'total' | 'items'
  except?: string | null
  page?: number
  per_page?: number
}

export interface PosDraftPage {
  data: PosDraftRow[]
  meta: {
    total: number
    current_page: number
    last_page: number
    all: number
    ages: { hour: number; today: number; older: number }
    cashiers: { id: string; name: string; count: number }[]
  }
}

export const posApi = {
  /** Unfinished sales of a branch, filtered, a page at a time. */
  async drafts(branchId: string, filters: PosDraftFilters = {}): Promise<PosDraftPage> {
    const params = Object.fromEntries(
      Object.entries({ branch_id: branchId, ...filters, held: filters.held ? 1 : undefined }).filter(
        ([, v]) => v !== null && v !== undefined && v !== '',
      ),
    )
    const { data } = await http.get<PosDraftPage>('/pos/drafts', { params })
    return data
  },
  async draft(id: string): Promise<PosDraftRow & { payload: Record<string, unknown> }> {
    const { data } = await http.get<{ data: PosDraftRow & { payload: Record<string, unknown> } }>(`/pos/drafts/${id}`)
    return data.data
  },
  async saveDraft(
    id: string,
    branchId: string,
    input: { client_id: string | null; label: string | null; items: number; total: number; payload: Record<string, unknown> },
  ): Promise<void> {
    await http.put(`/pos/drafts/${id}`, input, { params: { branch_id: branchId } })
  },
  async removeDraft(id: string): Promise<void> {
    await http.delete(`/pos/drafts/${id}`)
  },
  /** Holds a booked time for this cart, so other tills cannot sell it meanwhile. */
  async hold(
    input: {
      branch_id: string
      draft_id: string
      line_key: number
      service_id: string
      staff_member_id: string
      date: string
      time: string
      duration_minutes?: number | null
    },
    headers: Record<string, string> = {},
  ): Promise<{ id: string; line_key: number; expires_at: string }> {
    const { data } = await http.post<{ data: { id: string; line_key: number; expires_at: string } }>('/pos/holds', input, { headers })
    return data.data
  },
  /** The cart is still open: its held times run on. Answers which are still held. */
  async renewHolds(draftId: string): Promise<{ line_key: number; expires_at: string }[]> {
    const { data } = await http.post<{ data: { line_key: number; expires_at: string }[] }>('/pos/holds/renew', { draft_id: draftId })
    return data.data
  },
  async releaseHold(draftId: string, lineKey?: number): Promise<void> {
    await http.delete('/pos/holds', { params: { draft_id: draftId, ...(lineKey !== undefined ? { line_key: lineKey } : {}) } })
  },
  async catalog(branchId: string): Promise<PosCatalog> {
    const { data } = await http.get<{ data: PosCatalog }>('/pos/catalog', { params: { branch_id: branchId } })
    return data.data
  },
  async client(clientId: string, branchId: string): Promise<PosClient> {
    const { data } = await http.get<{ data: PosClient }>(`/pos/clients/${clientId}`, { params: { branch_id: branchId } })
    return data.data
  },
  /** Hold the booked services without payment until the end of today. */
  async reserve(input: ReserveInput, headers: Record<string, string> = {}): Promise<Appointment[]> {
    const { data } = await http.post<{ data: Appointment[] }>('/pos/reserve', input, { headers })
    return data.data
  },
  async checkout(input: CheckoutInput, headers: Record<string, string> = {}): Promise<Invoice> {
    const { data } = await http.post<Invoice>('/invoices', input, { headers })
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
    clientId?: string | null,
  ): Promise<Invoice> {
    const { data } = await http.post<Invoice>(`/invoices/${id}/refund`, {
      reason,
      refund_to: refundTo,
      lines,
      client_id: clientId ?? undefined,
    })
    return data
  },
}
