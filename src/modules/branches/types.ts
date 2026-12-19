// The branches records the API sends.

export interface Branch {
  id: string
  company_id: string
  code: string
  name_en: string
  name_ar: string
  phone: string | null
  email: string | null
  city: string | null
  district: string | null
  address_line: string | null
  timezone: string
  gender_policy: 'ladies' | 'gents' | 'mixed'
  opening_hours: Record<string, { open: string; close: string } | null> | null
  maintenance_windows?: { day: 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri'; start: string; end: string }[]
  is_active: boolean
  /** Only for people who see costs. */
  monthly_overheads?: string | null
  stations?: number | null
  /** Where staff may clock in from a phone, and how far away (metres). */
  latitude?: number | null
  longitude?: number | null
  attendance_radius?: number
  /** How far the branch is set up; on its page, and on the list with summary=1. */
  setup?: BranchSetup
  /** Seller details on tax invoices; empty = the company's. */
  legal_name_en?: string | null
  legal_name_ar?: string | null
  vat_number?: string | null
  cr_number?: string | null
  national_address?: Partial<Record<AddressPart, string | null>> | null
  /** On the branch page: the company's details, used where the branch has none. */
  company_seller?: {
    legal_name_en: string
    legal_name_ar: string | null
    vat_number: string | null
    cr_number: string | null
    address: Partial<Record<AddressPart, string | null>> | null
  }
}

export type AddressPart = 'street' | 'building_number' | 'district' | 'city' | 'postal_code' | 'additional_number'

export interface BranchSetup {
  services: number
  staff: number
  users: number
  warehouse: { id: string; code: string; name_en: string; name_ar: string | null } | null
  zatca: { status: string; environment: string; onboarded_at: string | null } | null
}

export interface BranchRef {
  id: string
  code: string
  name_en: string
  name_ar: string
}

export type WeeklyHours = Record<string, { open: string; close: string } | null>

export type DayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri'
