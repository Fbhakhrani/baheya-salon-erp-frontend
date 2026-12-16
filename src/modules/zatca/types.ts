/** ZATCA e-invoicing (phase 2): the branch units, and each invoice's signed e-invoice. */

export type ZatcaEnvironment = 'sandbox' | 'simulation' | 'production'
export type ZatcaDocumentStatus = 'pending' | 'reported' | 'warning' | 'rejected' | 'failed'

export interface ZatcaDevice {
  id: string
  branch_id: string
  environment: ZatcaEnvironment
  status: 'onboarding' | 'active' | 'failed'
  active: boolean
  serial: string
  common_name: string
  counter: number
  checks: Record<string, string> | null
  last_error: string | null
  onboarded_at: string | null
  certificate_expires_at: string | null
}

export interface ZatcaBranch {
  id: string
  code: string
  name_en: string
  name_ar: string
  /** What the seller details still lack, field => message. */
  missing: Record<string, string>
  /** Who sells at the branch: its own registration where set, else the company's. */
  seller?: {
    legal_name_en: string
    legal_name_ar: string | null
    vat_number: string | null
    cr_number: string | null
    own: { legal_name: boolean; vat_number: boolean; cr_number: boolean; address: boolean }
  }
  device: ZatcaDevice | null
}

export interface ZatcaDocument {
  id: string
  invoice_id: string
  invoice?: { id: string; code: string; type: 'invoice' | 'credit_note'; total: string; issued_at: string }
  environment: ZatcaEnvironment
  status: ZatcaDocumentStatus
  counter: number
  uuid: string
  hash: string
  previous_hash: string
  errors: string[]
  warnings: string[]
  attempts: number
  reported_at: string | null
  created_at: string
}

export interface ZatcaStatus {
  environment: ZatcaEnvironment
  /** The OTP the sandbox accepts, or null outside the sandbox. */
  fixed_otp: string | null
  company_id: string | null
  branches: ZatcaBranch[]
  counts: Record<ZatcaDocumentStatus, number>
  problems: ZatcaDocument[]
}

export interface CompanyAddress {
  street?: string | null
  building_number?: string | null
  additional_number?: string | null
  district?: string | null
  city?: string | null
  postal_code?: string | null
}

export interface Company {
  id: string
  legal_name_en: string
  legal_name_ar: string
  vat_number: string | null
  cr_number: string | null
  country: string
  currency: string
  address: CompanyAddress | null
}
