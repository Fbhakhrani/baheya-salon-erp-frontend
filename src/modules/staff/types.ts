import type { BranchRef, DayKey, WeeklyHours } from '@/modules/branches/types'
import type { CommissionRate } from '@/modules/services/types'

// The staff records the API sends.

export type PayType = 'salary_and_commission' | 'salary_only' | 'commission_only'

export interface StaffMember {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  mobile: string | null
  email: string | null
  gender: 'female' | 'male' | null
  job_title_en: string | null
  job_title_ar: string | null
  home_branch_id: string
  home_branch?: BranchRef | null
  branches?: BranchRef[]
  services?: { id: string; code: string; name_en: string; name_ar: string | null; category_id: string | null }[]
  services_count?: number
  user_id: string | null
  user?: { id: string; name: string; email: string } | null
  hired_on: string | null
  pay_type: PayType
  /** Only for people allowed to see salaries. */
  monthly_cost?: string | null
  color: string | null
  /** The hours that apply. Null: follows the opening hours of the branch. */
  working_hours: WeeklyHours | null
  /** How the hours are set: the branch hours, a shift with days off, or own hours for each day. */
  schedule_mode: ScheduleMode
  shift_id: string | null
  shift?: StaffShift | null
  days_off: DayKey[]
  is_active: boolean
  commission_override: CommissionRate | null
  created_at: string
}

/** What one staff member earns on one service, before VAT. */
export interface CommissionLine {
  service?: { id: string; code: string; name_en: string; name_ar: string | null; price: string }
  staff?: { id: string; code: string; name_en: string; name_ar: string | null }
  commission: CommissionRate
  net_price: string
  amount: string
  /** The service has its own rate, but the staff member's rate wins. */
  overridden: boolean
}

export type ScheduleMode = 'branch' | 'shift' | 'manual'

/** A named shift staff are assigned to; an end before the start is after midnight. */
export interface StaffShift {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  starts_at: string
  ends_at: string
  /** The whole business day. */
  all_day: boolean
  color: string | null
  is_active: boolean
  staff_count?: number
}

export interface StaffRef {
  id: string
  code?: string
  name_en: string
  name_ar: string | null
  color: string | null
  job_title_en?: string | null
  job_title_ar?: string | null
}
