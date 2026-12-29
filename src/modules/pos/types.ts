import type { Appointment, BookingOptions } from '@/modules/bookings/types'
import type { BranchRef } from '@/modules/branches/types'
import type { StockUnit } from '@/modules/inventory/types'
import type { ClientPackage, Deal, Package } from '@/modules/offers/types'
import type { TillTabby } from '@/modules/pos/tabbyApi'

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
  /** Wallet top-ups alone: printed as a payment receipt, without VAT or the ZATCA QR code. */
  is_receipt?: boolean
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
  /** Of what is covered: the part paid with package sessions (the rest with gift cards). */
  covered_by_packages?: string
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

/** One way of paying in the payment dialog. */
export interface PaymentRow {
  method: PaymentMethod
  amount: number
  reference: string
  /** Gift card payments: the card's code. */
  giftCode?: string
  /** Tabby at the till: the client's mobile the link goes to, and the link once sent. */
  phone?: string
  tabby?: TillTabby | null
}
