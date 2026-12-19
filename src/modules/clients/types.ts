import type { Branch } from '@/modules/branches/types'
import type { Locale } from '@/types/api'

// The clients records the API sends.

export interface Client {
  id: string
  code: string
  first_name: string
  last_name: string | null
  first_name_ar: string | null
  last_name_ar: string | null
  full_name: string
  full_name_ar: string | null
  mobile: string
  email: string | null
  gender: 'female' | 'male' | null
  birth_date: string | null
  preferred_branch_id: string | null
  preferred_branch?: Branch | null
  preferred_language: Locale
  notes: string | null
  allergies: string | null
  marketing_consent: { sms: boolean; whatsapp: boolean; email: boolean }
  tags: string[]
  source: string
  is_active: boolean
  last_visit_at: string | null
  created_at: string
  updated_at: string
}
