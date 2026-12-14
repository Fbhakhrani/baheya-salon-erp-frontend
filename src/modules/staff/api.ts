import { http } from '@/app/http'
import type { CommissionLine, CommissionType, PayType, StaffMember, UserSummary, WeeklyHours } from '@/types/api'

export interface StaffInput {
  name_en: string
  name_ar: string | null
  mobile: string | null
  email: string | null
  gender: 'female' | 'male' | null
  job_title_en: string | null
  job_title_ar: string | null
  home_branch_id: string
  /** Other branches; the home branch is always included. */
  branches: string[]
  /** Skills: services this person can do. */
  services: string[]
  user_id: string | null
  hired_on: string | null
  pay_type: PayType
  /** Sent only by people allowed to see salaries. */
  monthly_cost?: string | null
  color: string | null
  /** Null: the branch opening hours. */
  working_hours: WeeklyHours | null
  is_active: boolean
  commission_type: CommissionType | null
  commission_value: string | null
}

export const staffApi = {
  async get(id: string): Promise<StaffMember> {
    const { data } = await http.get<StaffMember>(`/staff/${id}`)
    return data
  },
  async create(input: StaffInput): Promise<StaffMember> {
    const { data } = await http.post<StaffMember>('/staff', input)
    return data
  },
  async update(id: string, input: Partial<StaffInput>): Promise<StaffMember> {
    const { data } = await http.patch<StaffMember>(`/staff/${id}`, input)
    return data
  },
  async remove(id: string): Promise<void> {
    await http.delete(`/staff/${id}`)
  },
  async commissions(id: string): Promise<CommissionLine[]> {
    const { data } = await http.get<{ data: CommissionLine[] }>(`/staff/${id}/commissions`)
    return data.data
  },
  /** Users of the business, to link a staff profile to a login. */
  async users(): Promise<UserSummary[]> {
    const { data } = await http.get<{ data: UserSummary[] }>('/users', { params: { per_page: 100 } })
    return data.data
  },
}
