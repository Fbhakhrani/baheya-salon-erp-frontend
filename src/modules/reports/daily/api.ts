import { http } from '@/app/http'

export interface SummaryBranch {
  id: string
  code: string
  name_en: string
  name_ar: string | null
}

export interface SummaryRow {
  id: string
  date: string
  branch: SummaryBranch | null
  sales: string
  invoices: number
  refunds: string
}

export interface SummaryData {
  invoices: number
  refunds_count: number
  sales: string
  refunds: string
  discounts: string
  vat: string
  net_total: string
  average_ticket: string
  same_day_last_week: { sales: string; invoices: number }
  payments: { method: string; amount: string }[]
  top_services: { name_en: string; name_ar: string | null; quantity: string; total: string }[]
  top_products: { name_en: string; name_ar: string | null; quantity: string; total: string }[]
  staff: { name_en: string; name_ar: string | null; services: number; total: string }[]
  visits: { booked: number; walk_ins: number; completed: number; no_shows: number; cancelled: number }
  tills: { closed: number; difference: string; to_review: number; still_open: number }
  new_clients: number
}

export const dailyApi = {
  async list(params: { branch_id?: string } = {}): Promise<SummaryRow[]> {
    return (await http.get<{ data: SummaryRow[] }>('/daily-summaries', { params })).data.data
  },
  async get(id: string): Promise<{ data: SummaryRow & { data: SummaryData }; same_day: SummaryRow[] }> {
    return (await http.get(`/daily-summaries/${id}`)).data
  },
}
