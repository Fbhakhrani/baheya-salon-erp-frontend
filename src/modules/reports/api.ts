import { http } from '@/app/http'

export type ReportName = 'sales' | 'payments' | 'staff' | 'items' | 'vat'

export interface ReportFilters {
  from: string
  to: string
  branch_id?: string
  kind?: string
}

export interface Report {
  data: Record<string, string | number | null>[]
  totals: Record<string, string | number>
  from: string
  to: string
}

const params = (f: ReportFilters) => ({ from: f.from, to: f.to, branch_id: f.branch_id || undefined, kind: f.kind || undefined })

export const reportsApi = {
  async get(name: ReportName, filters: ReportFilters): Promise<Report> {
    const { data } = await http.get<Report>(`/reports/${name}`, { params: params(filters) })
    return data
  },
  /** Downloads the report as a CSV file for a spreadsheet. */
  async csv(name: ReportName, filters: ReportFilters): Promise<void> {
    const { data } = await http.get<Blob>(`/reports/${name}`, { params: { ...params(filters), format: 'csv' }, responseType: 'blob' })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = `${name}-${filters.from}-to-${filters.to}.csv`
    link.click()
    URL.revokeObjectURL(url)
  },
}
