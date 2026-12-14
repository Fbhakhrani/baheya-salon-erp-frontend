import { http } from '@/app/http'

export interface ShiftTotals {
  invoices: number
  credit_notes: number
  sales: string
  refunds: string
  discounts: string
  vat: string
  by_method: Record<string, string>
  change_given: string
  cash_in: string
  cash_out: string
  opening_cash: string
  expected_cash: string
}

export interface CashMovement {
  id: string
  kind: 'in' | 'out'
  amount: string
  reason: string
  user: string | null
  created_at: string | null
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
  async close(id: string, countedCash: number, notes: string | null): Promise<CashShift> {
    const { data } = await http.post<CashShift>(`/pos/shifts/${id}/close`, { counted_cash: countedCash, notes })
    return data
  },
  async list(params: { page?: number; branch_id?: string; status?: string }): Promise<Page<CashShift>> {
    const { data } = await http.get<Page<CashShift>>('/shifts', { params })
    return data
  },
  async show(id: string): Promise<CashShift> {
    const { data } = await http.get<{ data: CashShift } | CashShift>(`/shifts/${id}`)
    return 'data' in data ? data.data : data
  },
}
