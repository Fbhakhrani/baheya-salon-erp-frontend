import { http } from '@/app/http'
import type { Paginated } from '@/types/api'

export type LossHandling = 'write_off' | 'deduct' | 'choose'
type Named = { id: string; code?: string; name_en: string; name_ar: string | null }

/** A tool, kit or uniform an employee holds. */
export interface CustodyItem {
  id: string
  issue_code: string
  issued_at: string
  product: Named & { unit: string }
  employee: Named & { status: string }
  department: Named | null
  branch: Named
  quantity: string
  held: string
  unit_cost: string
  value_held: string
  status: 'held' | 'settled'
  pending_charges: number
}

/** How (part of) a custody item was settled. */
export interface CustodySettlement {
  id: string
  code: string
  quantity: string
  condition: 'good' | 'damaged' | 'lost'
  outcome: 'returned' | 'written_off' | 'charged'
  value: string
  charge_amount: string | null
  months: number | null
  first_month: string | null
  status: 'done' | 'pending' | 'approved' | 'rejected'
  notes: string | null
  decision_note: string | null
  settled_at: string
  decided_at: string | null
  settled_by: string | null
  decided_by: string | null
  item: { id: string; issue_code: string; product: Named & { unit: string }; employee: Named & { status: string }; branch: Named }
  deductions?: { month: string; amount: string; paid: boolean }[]
  can_decide?: boolean
}

export interface CustodyList {
  data: CustodyItem[]
  meta: Paginated<CustodyItem>['meta']
  totals: { items: number; employees: number; value_held: string; pending_charges: number }
  loss_handling: LossHandling
}

export interface EmployeeCustody {
  employee: Named & { status: string; branch: Named | null; department: Named | null; position: Named | null }
  company: { legal_name_en: string; legal_name_ar: string | null; cr_number?: string | null } | null
  held: CustodyItem[]
  history: CustodySettlement[]
  value_held: string
  loss_handling: LossHandling
  /** Company assets she holds (kept in the asset register, shown here too). */
  assets: { id: string; code: string; name_en: string; name_ar: string | null; serial_number: string | null; since: string | null }[]
  /** Maintenance she reported, or carried out as the technician. */
  maintenance: {
    id: string
    code: string
    kind: 'repair' | 'service'
    status: string
    problem: string
    reported_on: string
    completed_on: string | null
    asset_code: string
    asset_en: string
    asset_ar: string | null
    role: 'reporter' | 'technician'
  }[]
}

export interface SettleInput {
  quantity: number
  condition: 'good' | 'damaged' | 'lost'
  handling?: 'write_off' | 'charge' | null
  charge_amount?: number | null
  months?: number | null
  notes?: string | null
}

export const custodyApi = {
  async list(params: Record<string, string | number | boolean | undefined>): Promise<CustodyList> {
    const { data } = await http.get<CustodyList>('/custody', { params })
    return data
  },
  async employee(id: string): Promise<EmployeeCustody> {
    const { data } = await http.get<EmployeeCustody>(`/custody/employees/${id}`)
    return data
  },
  async settle(itemId: string, payload: SettleInput): Promise<CustodySettlement> {
    const { data } = await http.post<CustodySettlement>(`/custody/${itemId}/settle`, payload)
    return data
  },
  async charges(status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending'): Promise<CustodySettlement[]> {
    const { data } = await http.get<{ data: CustodySettlement[] }>('/custody/charges', { params: { status } })
    return data.data
  },
  async decide(
    id: string,
    payload: { decision: 'approve' | 'reject'; note?: string | null; charge_amount?: number | null; months?: number | null },
  ): Promise<CustodySettlement> {
    const { data } = await http.post<CustodySettlement>(`/custody/charges/${id}/decide`, payload)
    return data
  },
}
