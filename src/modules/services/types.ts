import type { BranchRef } from '@/modules/branches/types'

// The services records the API sends.

export type CommissionType = 'percent' | 'fixed'

/** A commission rate and where it comes from: staff > service > business default. */
export interface CommissionRate {
  type: CommissionType
  value: string
  /** 'none': salary-only staff earn no commission. */
  source: 'staff' | 'service' | 'default' | 'none'
}

/** One part of a cost worked out per minute (salary time, overheads). */
export interface PerMinuteCost {
  amount: string
  per_minute: string | null
  basis: 'staff' | 'average' | 'branch' | 'not_salaried' | 'no_salary_data' | 'no_overhead_data'
}

/** Standard cost of a service at one branch; amounts before VAT. */
export interface ServiceCostRow {
  branch: BranchRef
  price: string
  net_price: string
  materials: string
  commission: { rate: CommissionRate; amount: string }
  salary: PerMinuteCost | null
  overhead: PerMinuteCost | null
  total: string
  margin: string
  margin_percent: string | null
}

export interface ServiceCategory {
  id: string
  department_id?: string | null
  name_en: string
  name_ar: string | null
  sort_order: number
  is_active: boolean
  services_count?: number
}

export type ServiceGender = 'ladies' | 'gents' | 'all'

export interface ServiceBranch {
  id: string
  code: string
  name_en: string
  name_ar: string
  /** The branch's own price, if different from the service price. */
  own_price: string | null
  /** What clients pay at this branch. */
  price: string
}

export interface Service {
  id: string
  code: string
  category_id: string | null
  category?: ServiceCategory | null
  name_en: string
  name_ar: string | null
  description: string | null
  duration_minutes: number
  price: string
  gender: ServiceGender
  online_booking: boolean
  color: string | null
  is_active: boolean
  commission_override: CommissionRate | null
  commission: CommissionRate
  branches?: ServiceBranch[]
  branches_count?: number
  created_at: string
}

/** A service department (apart from HR's) with its service categories and its seats at each branch. */
export interface ServiceDepartment {
  id: string
  name_en: string
  name_ar: string | null
  sort_order: number
  is_active: boolean
  /** branch id => seats; a branch not listed has no limit */
  seats: Record<string, number>
  category_ids: string[]
}
