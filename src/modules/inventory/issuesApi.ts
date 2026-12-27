import { http } from '@/app/http'

/** A service on an invoice, as the store keeper sees it. */
export interface IssueService {
  invoice_line_id: string
  invoice_id: string
  code: string
  issued_at: string
  branch_id: string
  service_id: string | null
  name_en: string
  name_ar: string | null
  quantity: string
  refunded: boolean
  staff_member_id: string | null
  staff_en: string | null
  staff_ar: string | null
  client: string | null
  issues: number
  issued_value: string
  recipe_items: number
  /** Where the service's visit stands now. */
  step: string | null
  queue_number: number | null
  service_starts_at: string | null
  no_materials: boolean
}

export interface IssueLine {
  product_id: string
  code: string
  name_en: string
  name_ar: string | null
  unit: string
  quantity: string
  standard_quantity: string | null
  unit_cost: string
  value: string
  /** The lots the line took and how much of each, on the issue's own page. */
  lots?: { number: string; quantity: string }[]
}

type NameRef = { name_en: string; name_ar: string | null }

export interface MaterialIssue {
  id: string
  code: string
  status: 'issued' | 'cancelled'
  purpose?: 'service' | 'internal'
  department?: string | null
  no_materials?: boolean
  value: string
  notes: string | null
  issued_at: string
  cancelled_at: string | null
  issued_by: string | null
  lines: IssueLine[]
  /** On the issue's own page: where, for which visit or department, and by whom. */
  branch?: NameRef & { id: string; code: string }
  invoice?: { id: string; code: string } | null
  service?: NameRef | null
  department_name?: NameRef | null
  staff?: (NameRef & { id: string }) | null
  employee?: (NameRef & { id: string; code: string }) | null
}

export interface IssueServiceDetail {
  invoice_line_id: string
  name_en: string
  name_ar: string | null
  quantity: string
  invoice: { id: string; code: string; issued_at: string }
  client: string | null
  staff: { id: string; name_en: string; name_ar: string | null } | null
  warehouse: { id: string; code: string; name_en: string; name_ar: string | null } | null
  suggested: {
    product_id: string
    code: string
    name_en: string
    name_ar: string | null
    unit: string
    quantity: string
    on_hand: string
  }[]
  issues: MaterialIssue[]
}

export interface UsageRow {
  key: string | null
  name_en: string | null
  name_ar: string | null
  unit: string | null
  services: number
  value: string
  standard_value: string
  difference: string
  quantity: string | null
  standard_quantity: string | null
}

export interface UsageTotals {
  services: number
  value: string
  standard_value: string
  difference: string
}

export const issuesApi = {
  async services(params: { date: string; branch_id?: string; status?: string; q?: string }) {
    const { data } = await http.get<{ data: IssueService[]; counts: Record<'all' | 'pending' | 'issued', number> }>(
      '/material-issues/services',
      {
        params: { ...params, branch_id: params.branch_id || undefined, q: params.q || undefined },
      },
    )
    return data
  },
  async service(lineId: string): Promise<IssueServiceDetail> {
    const { data } = await http.get<IssueServiceDetail>(`/material-issues/services/${lineId}`)
    return data
  },
  async issue(payload: {
    invoice_line_id: string
    notes?: string
    lines: { product_id: string; quantity: number }[]
  }): Promise<MaterialIssue> {
    const { data } = await http.post<MaterialIssue>('/material-issues', payload)
    return data
  },
  /** The service used none of its materials: recorded with the reason. */
  async none(invoiceLineId: string, notes: string): Promise<MaterialIssue> {
    const { data } = await http.post<MaterialIssue>('/material-issues/none', { invoice_line_id: invoiceLineId, notes })
    return data
  },
  /** Materials for internal use (towels, cleaning, the office): to a department or a person. */
  async internal(payload: {
    branch_id: string
    department?: string | null
    department_id?: string | null
    employee_id?: string | null
    staff_member_id?: string | null
    notes: string
    lines: { product_id: string; quantity: number }[]
  }): Promise<MaterialIssue> {
    const { data } = await http.post<MaterialIssue>('/material-issues', { purpose: 'internal', ...payload })
    return data
  },
  async show(id: string): Promise<MaterialIssue> {
    const { data } = await http.get<MaterialIssue>(`/material-issues/${id}`)
    return data
  },
  async cancel(id: string): Promise<MaterialIssue> {
    const { data } = await http.post<MaterialIssue>(`/material-issues/${id}/cancel`)
    return data
  },
  async usage(params: { from: string; to: string; branch_id?: string; group: 'staff' | 'service' | 'product' }) {
    const { data } = await http.get<{ data: UsageRow[]; totals: UsageTotals }>('/material-issues/usage', {
      params: { ...params, branch_id: params.branch_id || undefined },
    })
    return data
  },
}
