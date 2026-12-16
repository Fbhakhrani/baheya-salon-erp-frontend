import { http } from '@/app/http'
import type {
  CommissionLine,
  CommissionType,
  DayKey,
  Paginated,
  PayType,
  ScheduleMode,
  StaffMember,
  StaffShift,
  UserSummary,
  WeeklyHours,
} from '@/types/api'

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
  /** How the hours are set; the server works out working_hours for a shift. */
  schedule_mode: ScheduleMode
  shift_id: string | null
  days_off: DayKey[]
  /** Own hours for each day (manual). Null: the branch opening hours. */
  working_hours: WeeklyHours | null
  is_active: boolean
  commission_type: CommissionType | null
  commission_value: string | null
}

export interface ShiftInput {
  name_en: string
  name_ar: string | null
  starts_at: string
  ends_at: string
  all_day: boolean
  color: string | null
  is_active: boolean
}

export const shiftsApi = {
  async list(activeOnly = false): Promise<StaffShift[]> {
    const { data } = await http.get<StaffShift[]>('/staff-shifts', { params: activeOnly ? { active: 1 } : {} })
    return data
  },
  async create(input: ShiftInput): Promise<StaffShift> {
    const { data } = await http.post<StaffShift>('/staff-shifts', input)
    return data
  },
  async update(id: string, input: Partial<ShiftInput>): Promise<StaffShift> {
    const { data } = await http.patch<StaffShift>(`/staff-shifts/${id}`, input)
    return data
  },
  async remove(id: string): Promise<void> {
    await http.delete(`/staff-shifts/${id}`)
  },
  /** Puts these staff on the shift with the same days off. */
  async assign(id: string, staffIds: string[], daysOff: DayKey[]): Promise<number> {
    const { data } = await http.post<{ data: { assigned: number } }>(`/staff-shifts/${id}/assign`, {
      staff_member_ids: staffIds,
      days_off: daysOff,
    })
    return data.data.assigned
  },
}

export const staffApi = {
  /** Every active staff member, for pickers, however many there are. */
  async allActive(): Promise<StaffMember[]> {
    const staff: StaffMember[] = []
    for (let page = 1; ; page++) {
      const { data } = await http.get<Paginated<StaffMember>>('/staff', {
        params: { page, per_page: 100, sort: 'name_en', q: JSON.stringify({ filters: ['active'] }) },
      })
      staff.push(...data.data)
      if (page >= data.meta.last_page) return staff
    }
  },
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
