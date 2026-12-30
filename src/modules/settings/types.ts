import type { CommissionType } from '@/modules/services/types'

// The settings records the API sends.

export interface BusinessSettings {
  commission_type: CommissionType
  commission_value: string | number
  vat_rate: string | number
  costing_include_salary: boolean
  costing_include_overheads: boolean
  costing_adjust_usage: boolean
  costing_hours_per_month: string | number
  booking_slot_minutes: number
  booking_horizon_months?: number
  pay_before_start: boolean
  pos_booking_order?: 'staff_first' | 'time_first'
  pos_require_shift?: boolean
  gift_card_months: number
  refund_approval_limit?: number | string
  till_blind_close?: boolean
  till_tolerance?: number | string
  till_review_all?: boolean
  supplier_payments_need_request?: boolean
  payment_request_threshold?: string | number
  daily_checks_off?: string[]
  till_open_hours?: number | string
  hr_expiry_days?: number | string
  offer_expiry_days?: number | string
  refund_wait_hours?: number | string
  lapsed_days?: number | string
  assets_capitalise_min?: number | string
  assets_charge_losses?: boolean
  inventory_issue_materials?: boolean
  materials_before_done?: boolean
}
