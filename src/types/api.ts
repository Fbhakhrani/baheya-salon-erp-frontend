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

export type CommissionType = 'percent' | 'fixed'

/** A commission rate and where it comes from: staff > service > business default. */
export interface CommissionRate {
  type: CommissionType
  value: string
  /** 'none': salary-only staff earn no commission. */
  source: 'staff' | 'service' | 'default' | 'none'
}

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
  daily_checks_off?: string[]
  till_open_hours?: number | string
  hr_expiry_days?: number | string
  offer_expiry_days?: number | string
  refund_wait_hours?: number | string
  lapsed_days?: number | string
  inventory_issue_materials?: boolean
  materials_before_done?: boolean
}

export type PayType = 'salary_and_commission' | 'salary_only' | 'commission_only'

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

export interface BranchRef {
  id: string
  code: string
  name_en: string
  name_ar: string
}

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

export interface UserSummary {
  id: string
  name: string
  email: string
}

export type StockUnit = 'g' | 'ml' | 'piece'

export interface ProductCategory {
  id: string
  name_en: string
  name_ar: string | null
  sort_order: number
  products_count?: number
}

export interface WarehouseRef {
  id: string
  code: string
  name_en: string
  name_ar: string | null
}

export interface Warehouse extends WarehouseRef {
  branch_id: string | null
  is_active: boolean
  is_central: boolean
  /** Branch-scoped users can only use their branches' warehouses. */
  can_use: boolean
}

export interface Product {
  id: string
  code: string
  barcode: string | null
  category_id: string | null
  category?: { id: string; name_en: string; name_ar: string | null } | null
  name_en: string
  name_ar: string | null
  unit: StockUnit
  purchase_unit_en: string | null
  purchase_unit_ar: string | null
  purchase_factor: string
  /** consumable: used up when issued; custody: held by an employee until returned. */
  kind: 'consumable' | 'custody'
  used_in_services: boolean
  sold_to_clients: boolean
  sale_price: string | null
  reorder_level: string | null
  is_active: boolean
  on_hand: string | null
  low_stock: boolean
  /** Only for people who see costs. */
  average_cost?: string
  stock_value?: string
  stock?: { warehouse: WarehouseRef; quantity: string }[]
}

export type StockDocumentType = 'receipt' | 'adjustment' | 'transfer' | 'return'

export interface StockDocument {
  id: string
  code: string
  type: StockDocumentType
  warehouse?: WarehouseRef
  to_warehouse?: WarehouseRef | null
  supplier: string | null
  supplier_id?: string | null
  vat_rate?: string | null
  reference: string | null
  document_date: string
  notes: string | null
  user?: string | null
  lines_count?: number
  /** Purchasing documents tied to it (for people who see purchasing). */
  links?: {
    order: { id: string; code: string } | null
    return_of: { id: string; code: string } | null
    returns: { id: string; code: string }[]
    bill: { id: string; code: string; kind: 'bill' | 'debit_note'; total: string; paid: string } | null
    landed_costs: { id: string; code: string; amount: string }[]
  }
  lines?: {
    product: Pick<Product, 'id' | 'code' | 'name_en' | 'name_ar' | 'unit' | 'purchase_unit_en' | 'purchase_unit_ar'>
    quantity: string
    in_purchase_units: boolean
    stock_quantity: string
    unit_cost: string | null
  }[]
  created_at: string
}

export interface StockMove {
  id: string
  kind: 'receipt' | 'adjustment' | 'transfer_in' | 'transfer_out' | 'consumption' | 'sale'
  quantity: string
  balance_after: string
  unit_cost?: string
  value?: string
  reference: string | null
  source_id: string | null
  warehouse?: { id: string; name_en: string; name_ar: string | null }
  user?: string | null
  created_at: string
}

export interface RecipeLine {
  product: Pick<Product, 'id' | 'code' | 'name_en' | 'name_ar' | 'unit'>
  quantity: string
  cost: string | null
}

export type AppointmentStatus = 'waiting' | 'booked' | 'confirmed' | 'arrived' | 'in_service' | 'completed' | 'cancelled' | 'no_show'
export type AppointmentSource = 'front_desk' | 'phone' | 'whatsapp' | 'online' | 'walk_in'
export type WeeklyHours = Record<string, { open: string; close: string } | null>

export type DayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri'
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

export interface AppointmentLine {
  id: string
  service: { id: string; code: string; name_en: string; name_ar: string | null; color: string | null }
  staff: StaffRef | null
  staff_requested: boolean
  starts_at: string
  ends_at: string
  duration_minutes: number
  price: string
}

/** A service on the supervisor's desk: what paid it and whether its materials were issued. */
export interface DeskLine extends AppointmentLine {
  invoice: { id: string; code: string; invoice_line_id: string; refunded: boolean } | null
  /** none: the service uses no recorded materials (or issuing is off). */
  materials: 'none' | 'pending' | 'issued'
}

export interface DeskVisit extends Omit<Appointment, 'lines'> {
  lines: DeskLine[]
}

export interface SupervisorDesk {
  date: string
  today: string
  now: string
  visits: DeskVisit[]
  counts: { to_check_in: number; in_service: number; completed: number; cancelled: number }
}

export interface Appointment {
  id: string
  code: string
  status: AppointmentStatus
  source: AppointmentSource
  date: string
  queue_number: number | null
  starts_at: string
  ends_at: string
  total: string
  invoice_id: string | null
  reserved_until?: string | null
  notes: string | null
  cancel_reason: string | null
  branch_id: string
  branch?: BranchRef & { timezone: string }
  client: {
    id: string
    code: string
    full_name: string
    full_name_ar: string | null
    mobile: string
    gender: 'female' | 'male' | null
    allergies: string | null
    notes: string | null
  } | null
  guest_name: string | null
  lines?: AppointmentLine[]
  next_statuses: AppointmentStatus[]
  editable: boolean
  created_by?: string | null
  arrived_at: string | null
  started_at: string | null
  completed_at: string | null
  cancelled_at: string | null
  created_at: string | null
}

export interface TimeOff {
  id: string
  staff_member_id: string
  reason: string | null
  starts_at: string
  ends_at: string
}

export interface CalendarDay {
  date: string
  branch_id: string
  timezone: string
  now: string
  slot_minutes: number
  opening: { starts_at: string; ends_at: string } | null
  window: { starts_at: string; ends_at: string }
  /** on_leave: approved leave that day ('' when the leave type has no name), else null. */
  staff: (StaffRef & { hours: { starts_at: string; ends_at: string } | null; on_leave?: string | null })[]
  appointments: Appointment[]
  time_off: TimeOff[]
}

export interface BookingOptions {
  services: {
    id: string
    code: string
    name_en: string
    name_ar: string | null
    duration_minutes: number
    price: string
    color: string | null
    category: { id: string; name_en: string; name_ar: string | null } | null
    staff_ids: string[]
  }[]
  staff: StaffRef[]
}

export interface Availability {
  duration_minutes: number
  staff: StaffRef[]
  slots: { time: string; starts_at: string; staff_ids: string[] }[]
}

/** Days ahead on which a service can still be booked. */
export interface BookingDays {
  today: string
  days: { date: string; free: boolean }[]
}

export interface RangeVisit {
  id: string
  code: string
  status: AppointmentStatus
  queue_number: number | null
  starts_at: string
  ends_at: string
  paid: boolean
  client: { full_name: string; full_name_ar: string | null } | null
  guest_name: string | null
  lines: {
    id: string
    starts_at: string
    duration_minutes: number
    service: { name_en: string; name_ar: string | null; color: string | null }
    staff: { id: string; name_en: string; name_ar: string | null; color: string | null } | null
  }[]
}

export interface CalendarRange {
  from: string
  to: string
  timezone: string
  days: { date: string; visits: number; services: number; minutes: number; more: number; items: RangeVisit[] }[]
  staff: { id: string; code: string | null; name_en: string; name_ar: string | null; color: string | null }[]
}

export interface QueueBoard {
  date: string
  now: string
  waiting: Appointment[]
  in_service: Appointment[]
  expected: Appointment[]
  done: Appointment[]
  staff: (StaffRef & { busy_until: string | null; busy_with: 'booking' | 'time_off' | 'leave' | null; free_until: string | null })[]
}

export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'stc_pay' | 'tabby' | 'tamara' | 'amazon' | 'wallet' | 'gift_card'
export type InvoiceLineKind = 'service' | 'product' | 'wallet_topup' | 'gift_card' | 'package'

export interface InvoiceLine {
  id: string
  kind: InvoiceLineKind
  item_id: string | null
  name_en: string
  name_ar: string | null
  staff: { id: string; name_en: string; name_ar: string | null } | null
  appointment_line_id: string | null
  gift_card_item_id: string | null
  client_package_item_id: string | null
  discount_source: DiscountSource | null
  discount_label: string | null
  quantity: string
  unit_price: string
  gross: string
  discount: string
  /** The voucher's share of the discount. */
  voucher_discount?: string
  vat_rate: string
  net: string
  vat: string
  total: string
  commission?: string
  /** How much of the line has been refunded so far. */
  refunded_quantity?: string
  /** On a credit note: the invoice line it refunds. */
  original_line_id?: string | null
  /** What the line cost the business (products sold or used); only for those who see stock values. */
  cost?: string | null
}

export interface Invoice {
  id: string
  code: string
  type: 'invoice' | 'credit_note'
  branch_id: string
  branch?: BranchRef & {
    timezone: string
    phone: string | null
    city: string | null
    address_line: string | null
    company: { legal_name_en: string; legal_name_ar: string; vat_number: string | null; cr_number: string | null } | null
  }
  client?: { id: string; code: string; full_name: string; full_name_ar: string | null; mobile: string } | null
  guest_name: string | null
  gross: string
  discount: string
  voucher_discount?: string
  voucher?: { id: string; code: string; name_en: string; name_ar: string | null } | null
  net: string
  vat: string
  total: string
  paid: string
  change: string
  qr: string | null
  /** The signed e-invoice (ZATCA phase 2), when the branch is onboarded. */
  zatca?: { status: 'pending' | 'reported' | 'warning' | 'rejected' | 'failed'; counter: number; environment: string } | null
  reason: string | null
  notes: string | null
  lines?: InvoiceLine[]
  payments?: { method: PaymentMethod; amount: string; reference: string | null }[]
  lines_count?: number
  issued_by?: string | null
  issued_at: string
  refunded_at: string | null
  original?: { id: string; code: string } | null
  credit_note?: { id: string; code: string } | null
  credit_notes?: { id: string; code: string; total: string }[]
}

export interface PosProduct {
  id: string
  code: string
  barcode: string | null
  name_en: string
  name_ar: string | null
  price: string
  unit: StockUnit
  on_hand: string
  category: { id: string; name_en: string; name_ar: string | null } | null
}

export interface PosCatalog extends BookingOptions {
  products: PosProduct[]
  packages: Package[]
  deals: Deal[]
}

export interface PosClient {
  wallet_balance: string
  visits: Appointment[]
  packages: ClientPackage[]
}

export interface GiftCard {
  id: string
  code: string
  type: 'value' | 'services'
  status: 'active' | 'used' | 'expired' | 'void'
  amount: string
  balance: string | null
  branch?: { id: string; name_en: string; name_ar: string }
  client?: { id: string; code: string; full_name: string; full_name_ar: string | null } | null
  recipient_name: string | null
  recipient_mobile: string | null
  message: string | null
  expires_on: string | null
  invoice_id: string | null
  voided_at: string | null
  items?: {
    id: string
    service_id: string
    service: { id: string; name_en: string; name_ar: string | null } | null
    quantity: number
    used: number
    remaining: number
    unit_price: string
  }[]
  moves?: {
    id: string
    kind: 'issue' | 'redeem' | 'refund' | 'extend' | 'void'
    amount: string | null
    quantity: number | null
    note: string | null
    service: { name_en: string; name_ar: string | null } | null
    invoice: { id: string; code: string } | null
    user: string | null
    created_at: string
  }[]
  created_at: string
}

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

export type DiscountSource = 'manual' | 'membership' | 'deal' | 'bundle' | 'voucher' | 'gift_card' | 'package'

export interface CartQuote {
  lines: {
    input: number
    kind: InvoiceLineKind
    name_en: string
    name_ar: string | null
    quantity: string
    unit_price: string
    gross: string
    discount: string
    discount_source: DiscountSource | null
    discount_label: string | null
    net: string
    vat: string
    total: string
  }[]
  gross: string
  covered: string
  offers: string
  voucher: string
  discount: string
  net: string
  vat: string
  total: string
  voucher_info: {
    id: string
    code: string
    name_en: string
    name_ar: string | null
    discount_type: 'percent' | 'fixed'
    value: string
  } | null
}
