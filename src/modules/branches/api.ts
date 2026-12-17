import { http } from '@/app/http'
import type { AddressPart, Branch, BranchSetup, WeeklyHours } from '@/types/api'

export interface BranchInput {
  code: string
  name_en: string
  name_ar: string
  phone: string | null
  email: string | null
  city: string | null
  district: string | null
  address_line: string | null
  timezone: string
  gender_policy: Branch['gender_policy']
  opening_hours: WeeklyHours | null
  /** Weekly maintenance closures of a branch open around the clock. */
  maintenance_windows: MaintenanceWindow[]
  is_active: boolean
  latitude: number | null
  longitude: number | null
  attendance_radius: number
  /** Sent only by people who manage settings. */
  monthly_overheads?: string | null
  stations?: number | null
  /** Seller details on tax invoices; null = the company's. Sent only by people who set up e-invoicing. */
  legal_name_en?: string | null
  legal_name_ar?: string | null
  vat_number?: string | null
  cr_number?: string | null
  national_address?: Partial<Record<AddressPart, string | null>> | null
  /** A new branch: start from another branch's services and staff. */
  copy_from?: string | null
  copy?: ('services' | 'staff')[]
}

export type CopyWhat = 'services' | 'staff'

export const branchesApi = {
  async list(summary = false): Promise<Branch[]> {
    const { data } = await http.get<{ data: Branch[] }>('/branches', { params: summary ? { summary: 1 } : {} })
    return data.data
  },
  async get(id: string): Promise<Branch> {
    const { data } = await http.get<Branch>(`/branches/${id}`)
    return data
  },
  async create(input: BranchInput): Promise<Branch & { copied: Record<CopyWhat, number> }> {
    const { data } = await http.post<Branch & { copied: Record<CopyWhat, number> }>('/branches', input)
    return data
  },
  async update(id: string, input: Partial<BranchInput>): Promise<Branch> {
    const { data } = await http.patch<Branch>(`/branches/${id}`, input)
    return data
  },
  /** Offers another branch's services (with its prices) and/or staff here too. */
  async copy(id: string, from: string, copy: CopyWhat[]): Promise<{ copied: Record<CopyWhat, number>; setup: BranchSetup }> {
    const { data } = await http.post<{ data: { copied: Record<CopyWhat, number>; setup: BranchSetup } }>(`/branches/${id}/copy`, {
      from,
      copy,
    })
    return data.data
  },
  async makeWarehouse(id: string): Promise<BranchSetup> {
    const { data } = await http.post<{ data: BranchSetup }>(`/branches/${id}/warehouse`)
    return data.data
  },
}

export interface MaintenanceWindow {
  day: 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri'
  start: string
  end: string
}
