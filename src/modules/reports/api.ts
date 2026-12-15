import { http } from '@/app/http'
import type { Localized } from '@/components/search/types'

export type ReportName = 'sales' | 'payments' | 'staff' | 'commission' | 'items' | 'clients' | 'invoices' | 'vat'
export type SalesGroup = 'day' | 'week' | 'month' | 'branch' | 'cashier'
export type LookupField = 'staff' | 'client' | 'cashier' | 'category'

export interface ReportFilters {
  from: string
  to: string
  branch_id?: string
  group?: SalesGroup
  type?: '' | 'invoice' | 'credit_note'
  kind?: string[]
  method?: string[]
  staff_member_id?: string[]
  client_id?: string[]
  issued_by?: string[]
  category_id?: string[]
}

export interface Report {
  data: Record<string, string | number | null>[]
  totals: Record<string, string | number>
  from: string
  to: string
  /** All the rows that match; `shown` of them came back (long reports stop at 1,000 on screen). */
  count: number
  shown: number
}

/** The query string: empty filters left out, lists sent as key[]=a&key[]=b. */
function params(name: ReportName, f: ReportFilters): Record<string, unknown> {
  const out: Record<string, unknown> = { from: f.from, to: f.to }
  if (f.branch_id) out.branch_id = f.branch_id
  if (name === 'sales' && f.group) out.group = f.group
  if (f.type) out.type = f.type
  for (const key of ['kind', 'method', 'staff_member_id', 'client_id', 'issued_by', 'category_id'] as const) {
    if (f[key]?.length) out[key] = f[key]
  }
  return out
}

export const reportsApi = {
  async get(name: ReportName, filters: ReportFilters): Promise<Report> {
    const { data } = await http.get<Report>(`/reports/${name}`, { params: params(name, filters) })
    return data
  },
  /** Choices for a filter, by part of their name. */
  async lookup(field: LookupField, term: string): Promise<{ id: string; label: Localized }[]> {
    const { data } = await http.get<{ data: { id: string; label: Localized }[] }>(`/reports/lookup/${field}`, { params: { term } })
    return data.data
  },
  /** Downloads the report as a CSV file for a spreadsheet. */
  async csv(name: ReportName, filters: ReportFilters): Promise<void> {
    const { data } = await http.get<Blob>(`/reports/${name}`, {
      params: { ...params(name, filters), format: 'csv' },
      responseType: 'blob',
    })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = `${name}-${filters.from}-to-${filters.to}.csv`
    link.click()
    URL.revokeObjectURL(url)
  },
}
