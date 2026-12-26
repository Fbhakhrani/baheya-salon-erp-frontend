/** Shapes returned by the backend API (see the backend Http/Resources). */

export type Locale = 'ar' | 'en'

export interface Paginated<T> {
  data: T[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
    from: number | null
    to: number | null
  }
}

export interface Session {
  user: {
    id: string
    name: string
    email: string
    phone: string | null
    locale: Locale
    is_owner: boolean
    roles?: { en: string; ar: string }[]
  }
  company: {
    name_en: string
    name_ar: string | null
    currency: string
    timezone: string
  }
  permissions: string[]
  branch_ids: string[] | null
}

// Every module's API records, so screens can import them from one place.
export type * from '@/modules/bookings/types'
export type * from '@/modules/branches/types'
export type * from '@/modules/clients/types'
export type * from '@/modules/inventory/types'
export type * from '@/modules/offers/types'
export type * from '@/modules/pos/types'
export type * from '@/modules/services/types'
export type * from '@/modules/settings/types'
export type * from '@/modules/staff/types'
export type * from '@/modules/users/types'
