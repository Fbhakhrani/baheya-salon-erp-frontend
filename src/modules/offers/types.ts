import type { GiftCard } from '@/modules/pos/types'

// The offers records the API sends.

export type PackageKind = 'sessions' | 'bundle' | 'membership'

export interface Package {
  id: string
  code: string
  kind: PackageKind
  name_en: string
  name_ar: string | null
  description: string | null
  price: string
  validity_days: number | null
  discount_percent: string | null
  discount_applies: 'services' | 'products' | 'all' | null
  color: string | null
  is_active: boolean
  items?: {
    id: string
    service_id: string | null
    product_id: string | null
    quantity: number
    name_en: string | null
    name_ar: string | null
    price: string | null
  }[]
  created_at: string
}

export interface ClientPackage {
  id: string
  code: string
  kind: 'sessions' | 'membership'
  status: 'active' | 'used' | 'expired' | 'cancelled'
  name_en: string
  name_ar: string | null
  price: string
  starts_on: string
  expires_on: string | null
  discount_percent: string | null
  discount_applies: 'services' | 'products' | 'all' | null
  invoice_id: string | null
  items?: {
    id: string
    service_id: string
    service: { id: string; name_en: string; name_ar: string | null } | null
    quantity: number
    used: number
    remaining: number
    unit_value: string
  }[]
  moves?: GiftCard['moves']
  created_at: string
}

export interface Deal {
  id: string
  code: string
  kind: 'discount' | 'combo' | 'buy_get'
  status: 'running' | 'scheduled' | 'ended' | 'paused'
  name_en: string
  name_ar: string | null
  starts_on: string
  ends_on: string | null
  weekdays: string[] | null
  branch_ids: string[] | null
  applies_to: 'services' | 'products' | 'all'
  service_ids: string[] | null
  category_ids: string[] | null
  product_ids: string[] | null
  discount_type: 'percent' | 'fixed' | null
  value: string | null
  items: { service_id: string; quantity: number }[] | null
  price: string | null
  buy_quantity: number | null
  get_quantity: number | null
  get_percent: string | null
  is_active: boolean
}

export interface Voucher {
  id: string
  code: string
  status: 'running' | 'scheduled' | 'ended' | 'paused'
  name_en: string
  name_ar: string | null
  discount_type: 'percent' | 'fixed'
  value: string
  max_discount: string | null
  min_spend: string | null
  applies_to: 'services' | 'products' | 'all'
  service_ids: string[] | null
  category_ids: string[] | null
  product_ids: string[] | null
  with_offers: boolean
  branch_ids: string[] | null
  starts_on: string
  ends_on: string | null
  usage_limit: number | null
  per_client_limit: number | null
  is_active: boolean
  uses: number
  discount_given?: string
}
