import { http } from '@/app/http'

/** A shift's figures. In a blind close the cashier sees no money figures (null) until she has counted. */
export interface ShiftTotals {
  invoices: number
  credit_notes: number
  sales: string | null
  refunds: string | null
  /** Wallet top-ups and gift cards sold: money kept for clients, not sales. */
  prepaid?: string | null
  discounts: string | null
  vat: string | null
  by_method: Record<string, string | null>
  change_given: string | null
  cash_in: string
  cash_out: string
  opening_cash: string
  expected_cash: string | null
}

/** One way of paying, checked at closing. */
export interface ShiftCount {
  expected: string
  counted: string
  difference: string
  reference: string | null
}

export type ReviewStatus = 'pending' | 'approved' | 'flagged'

export interface ClosePayload {
  counted_cash?: number | null
  denominations?: Record<string, number> | null
  counts: Record<string, { counted: number | null; reference: string | null }>
  notes: string | null
}

/** Saudi notes and coins, in SAR. */
export const DENOMINATIONS = ['500', '200', '100', '50', '20', '10', '5', '2', '1', '0.5', '0.25', '0.1', '0.05']
/** Ways of paying not counted at the till. */
export const NOT_COUNTED = ['cash', 'wallet', 'gift_card']

export interface CashMovement {
  id: string
  kind: 'in' | 'out'
  amount: string
  reason: string
  /** Cash a cashier takes out waits for a branch manager's or the Accounts team's approval. */
  status: 'pending' | 'approved' | 'rejected'
  decision_note: string | null
  user: string | null
  created_at: string | null
}

/** A cash-out request, as an approver sees it. */
export interface CashOutRequest {
  id: string
  amount: string
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  decision_note: string | null
  created_at: string | null
  decided_at: string | null
  cashier: string | null
  decided_by: string | null
  shift: { id: string; code: string; status: 'open' | 'closed'; branch: { id: string; name_en: string; name_ar: string | null } }
}

export interface CashShift {
  id: string
  code: string
  status: 'open' | 'closed'
  branch: { id: string; name_en: string; name_ar: string | null } | null
  cashier: { id: string; name: string } | null
  closed_by: { id: string; name: string } | null
  opening_cash: string
  opened_at: string
  closed_at: string | null
  expected_cash: string | null
  counted_cash: string | null
  difference: string | null
  notes: string | null
  totals: ShiftTotals | null
  movements?: CashMovement[]
  blind: boolean
  counts: Record<string, ShiftCount> | null
  denominations: Record<string, number> | null
  review_status: ReviewStatus | null
  reviewed_by: { id: string; name: string } | null
  reviewed_at: string | null
  review_note: string | null
}

export interface Page<T> {
  data: T[]
  meta: { current_page: number; last_page: number; per_page: number; total: number }
}

/** The cashier's till: open it with a float, put cash in or take it out, count it at the end. */
export const shiftsApi = {
  async current(branchId: string): Promise<CashShift | null> {
    const { data } = await http.get<{ data: CashShift | null }>('/pos/shift', { params: { branch_id: branchId } })
    return data.data
  },
  async open(branchId: string, openingCash: number): Promise<CashShift> {
    const { data } = await http.post<CashShift>('/pos/shifts', { branch_id: branchId, opening_cash: openingCash })
    return data
  },
  async move(id: string, kind: 'in' | 'out', amount: number, reason: string): Promise<void> {
    await http.post(`/pos/shifts/${id}/movements`, { kind, amount, reason })
  },
  async cashOuts(params: { status?: string; page?: number }): Promise<Page<CashOutRequest>> {
    const { data } = await http.get<Page<CashOutRequest>>('/cash-outs', { params })
    return data
  },
  async decideCashOut(id: string, approve: boolean, note: string | null): Promise<void> {
    await http.post(`/cash-outs/${id}/decide`, { approve, note })
  },
  /** Closes the register: cash (or its notes and coins) and every other way of paying, each counted. */
  async close(id: string, payload: ClosePayload): Promise<CashShift> {
    const { data } = await http.post<CashShift>(`/pos/shifts/${id}/close`, payload)
    return data
  },
  async review(id: string, decision: 'approve' | 'flag', note: string | null): Promise<CashShift> {
    const { data } = await http.post<CashShift>(`/shifts/${id}/review`, { decision, note })
    return data
  },
  async list(params: { page?: number; branch_id?: string; status?: string; review?: string; sort?: string }): Promise<Page<CashShift>> {
    const { data } = await http.get<Page<CashShift>>('/shifts', { params })
    return data
  },
  async show(id: string): Promise<CashShift> {
    const { data } = await http.get<{ data: CashShift } | CashShift>(`/shifts/${id}`)
    return 'data' in data ? data.data : data
  },
}
