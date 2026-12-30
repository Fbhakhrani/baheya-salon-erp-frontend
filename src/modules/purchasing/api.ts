import { http } from '@/app/http'
import type { Paged } from '@/modules/accounting/api'

export type { Paged }

interface Named {
  id: string
  code?: string
  name_en: string
  name_ar: string | null
}

export interface SupplierOption extends Named {
  code: string
  vat_number: string | null
  payment_days: number | null
  currency?: string
}

export interface PayAccount {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  key: string | null
}

export type OrderStatus = 'draft' | 'approved' | 'partial' | 'received' | 'closed' | 'cancelled'

export interface OrderLine {
  id: string
  product_id: string
  quantity: string
  in_purchase_units: boolean
  unit_cost: string
  vat_rate: string
  received: string
  returned: string
  remaining: string
  /** Still to come in stock units (pieces, grams…). */
  remaining_stock: string
  product: {
    id: string
    code: string
    name_en: string
    name_ar: string | null
    unit: string
    purchase_unit_en: string | null
    purchase_unit_ar: string | null
    purchase_factor: string
    tracks_lots?: boolean
  }
}

export interface PurchaseOrder {
  id: string
  code: string
  supplier_id: string
  warehouse_id: string
  order_date: string
  expected_on: string | null
  status: OrderStatus
  subtotal: string
  vat: string
  total: string
  currency?: string
  exchange_rate?: string
  notes: string | null
  supplier: Named
  warehouse: Named & { branch_id: string }
}

export interface OrderDetail extends PurchaseOrder {
  lines: OrderLine[]
  receipts: { id: string; code: string; document_date: string; type: string }[]
  creator: { id: string; name: string } | null
  approver: { id: string; name: string } | null
  approved_at: string | null
}

export interface OrderInput {
  supplier_id: string
  warehouse_id: string
  order_date: string
  expected_on?: string | null
  notes?: string | null
  currency?: string
  exchange_rate?: string | null
  lines: { product_id: string; quantity: string; in_purchase_units: boolean; unit_cost: string; vat_rate: number }[]
}

export interface GoodsResult {
  id: string
  code: string
  bill: { id: string; code: string; kind: 'bill' | 'debit_note'; total: string } | null
}

export interface ReceiptOption {
  id: string
  code: string
  reference: string | null
  document_date: string
  warehouse_id: string
  supplier_id: string | null
  supplier_en: string | null
  supplier_ar: string | null
  vat_rate: string | null
  total: string
  currency?: string
  exchange_rate?: string
  lines: {
    product_id: string
    code: string
    name_en: string
    name_ar: string | null
    unit: string
    quantity: string
    unit_cost: string
    amount: string
    /** For a product that tracks lots: the lot this line brought in. */
    lot_number: string | null
    expires_on: string | null
    returnable: string
    /** For an asset: the units that can go back, to choose from (null for stock). */
    assets: { id: string; code: string; serial_number: string | null; cost: string; depreciated: string }[] | null
  }[]
}

export interface OpenRow {
  id: string
  code: string
  number: string | null
  date: string
  due_date: string | null
  total: string
  paid: string
  balance: string
  currency?: string
}

export interface OpenItems {
  balance: string
  balances?: Record<string, string>
  bills: OpenRow[]
  debit_notes: OpenRow[]
  advances: { id: string; code: string; date: string; amount: string; free: string; currency?: string }[]
}

export interface SupplierPayment {
  id: string
  code: string
  supplier_id: string
  date: string
  amount: string
  currency?: string
  exchange_rate?: string
  reference: string | null
  notes: string | null
  allocations_sum_amount?: string | null
  supplier: Named
  account: Named & { code: string }
}

export interface PaymentDetail extends SupplierPayment {
  allocated: string
  unallocated: string
  allocations: {
    id: string
    amount: string
    date: string
    bill: { id: string; code: string; number: string | null; bill_date: string; total: string; paid: string }
  }[]
  creator: { id: string; name: string } | null
  entry: { id: string; code: string } | null
  payment_request_id: string | null
}

export interface StatementLine {
  date: string
  type: 'bill' | 'debit_note' | 'payment' | 'bill_payment'
  id: string
  code: string
  reference: string | null
  /** In SAR, at the rate it stands at on the payable. */
  amount: string
  balance: string
  /** The document's own currency and amount. */
  currency?: string
  amount_currency?: string
}

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'paid' | 'cancelled'

export interface PaymentRequest {
  id: string
  code: string
  supplier_id: string
  amount: string
  needed_by: string | null
  reason: string | null
  status: RequestStatus
  requested_by: string
  decision_note: string | null
  decided_at: string | null
  created_at: string
  supplier: Named
  requester: { id: string; name: string } | null
  decider: { id: string; name: string } | null
  payment: { id: string; code: string } | null
  supplier_payment_id: string | null
}

export interface RequestDetail extends PaymentRequest {
  bills: { bill_id: string; amount: string; bill: OpenRow & { bill_date: string } }[]
}

export interface LandedCost {
  id: string
  code: string
  receipt_id: string
  supplier_id: string
  date: string
  description: string
  amount: string
  currency?: string
  exchange_rate?: string
  vat_rate: string
  split_by: 'value' | 'quantity'
  reference: string | null
  supplier: Named
  receipt: { id: string; code: string; document_date: string }
}

export interface LandedCostDetail extends LandedCost {
  shares: { product_id: string; amount: string; product: Named | null }[]
  bill: { id: string; code: string; total: string; paid: string } | null
}

type Query = Record<string, string | number | boolean | null | undefined>
const clean = (query: Query) => Object.fromEntries(Object.entries(query).filter(([, v]) => v !== '' && v !== null && v !== undefined))
const base = '/purchasing'

/** Where a supplier is paid. */
export interface SupplierBank {
  /** A bank abroad: typed, with a foreign IBAN or an account number and SWIFT code. */
  bank_abroad: boolean
  /** The bank from the list (null when typed). */
  bank_code: string | null
  bank_name: string | null
  iban: string | null
  account_number: string | null
  swift: string | null
  account_name: string | null
}

/** A bank operating in Saudi Arabia. */
export interface Bank {
  key: string
  name_en: string
  name_ar: string
  type: 'local' | 'digital' | 'foreign'
}

/** New bank details asked for a supplier: in effect once someone else approves them. */
export interface BankChange extends SupplierBank {
  id: string
  supplier_id: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  requested_by: string | null
  requested_by_id: string | null
  requested_at: string
  decided_by: string | null
  decided_at: string | null
  decision_note: string | null
}

export const purchasingApi = {
  suppliers: () => http.get<SupplierOption[]>(`${base}/suppliers`).then((r) => r.data),
  payAccounts: () => http.get<PayAccount[]>(`${base}/pay-accounts`).then((r) => r.data),
  receipts: (query: Query) => http.get<ReceiptOption[]>(`${base}/receipts`, { params: clean(query) }).then((r) => r.data),

  orders: (query: Query) => http.get<Paged<PurchaseOrder>>(`${base}/orders`, { params: clean(query) }).then((r) => r.data),
  order: (id: string) => http.get<OrderDetail>(`${base}/orders/${id}`).then((r) => r.data),
  createOrder: (data: OrderInput) => http.post<OrderDetail>(`${base}/orders`, data).then((r) => r.data),
  updateOrder: (id: string, data: OrderInput) => http.patch<OrderDetail>(`${base}/orders/${id}`, data).then((r) => r.data),
  approveOrder: (id: string) => http.post<OrderDetail>(`${base}/orders/${id}/approve`).then((r) => r.data),
  closeOrder: (id: string) => http.post<OrderDetail>(`${base}/orders/${id}/close`).then((r) => r.data),

  receive: (data: Record<string, unknown>) => http.post<GoodsResult>(`${base}/receipts`, data).then((r) => r.data),
  returnGoods: (data: Record<string, unknown>) => http.post<GoodsResult>(`${base}/returns`, data).then((r) => r.data),

  payments: (query: Query) => http.get<Paged<SupplierPayment>>(`${base}/payments`, { params: clean(query) }).then((r) => r.data),
  payment: (id: string) => http.get<PaymentDetail>(`${base}/payments/${id}`).then((r) => r.data),
  pay: (data: {
    supplier_id: string
    date: string
    account_id: string
    branch_id?: string | null
    amount: string
    reference?: string | null
    notes?: string | null
    payment_request_id?: string | null
    duplicate_reason?: string | null
    currency?: string
    exchange_rate?: string | null
    bills: { bill_id: string; amount: string }[]
  }) => http.post<PaymentDetail>(`${base}/payments`, data).then((r) => r.data),
  voidPayment: (id: string) => http.delete(`${base}/payments/${id}`),
  applyCredit: (bill: string, data: { supplier_payment_id?: string; debit_note_id?: string; amount: string }) =>
    http.post(`${base}/bills/${bill}/credits`, data).then((r) => r.data),
  openItems: (supplier: string) => http.get<OpenItems>(`${base}/suppliers/${supplier}/open-items`).then((r) => r.data),
  statement: (supplier: string, query: Query) =>
    http
      .get<{ opening: string; closing: string; lines: StatementLine[] }>(`${base}/suppliers/${supplier}/statement`, {
        params: clean(query),
      })
      .then((r) => r.data),

  requests: (query: Query) => http.get<Paged<PaymentRequest>>(`${base}/payment-requests`, { params: clean(query) }).then((r) => r.data),
  request: (id: string) => http.get<RequestDetail>(`${base}/payment-requests/${id}`).then((r) => r.data),
  createRequest: (data: {
    supplier_id: string
    amount: string
    needed_by?: string | null
    reason?: string | null
    bills: { bill_id: string; amount: string }[]
  }) => http.post<RequestDetail>(`${base}/payment-requests`, data).then((r) => r.data),
  decideRequest: (id: string, approve: boolean, note?: string | null) =>
    http.post<RequestDetail>(`${base}/payment-requests/${id}/decide`, { approve, note }).then((r) => r.data),
  cancelRequest: (id: string) => http.post<RequestDetail>(`${base}/payment-requests/${id}/cancel`).then((r) => r.data),

  /** A supplier's bank details, and the changes asked for them. */
  supplierBank: (supplierId: string) =>
    http.get<SupplierBank>(`/accounting/suppliers/${supplierId}`).then((r): SupplierBank => ({
      bank_abroad: !!r.data.bank_abroad,
      bank_code: r.data.bank_code ?? null,
      bank_name: r.data.bank_name,
      iban: r.data.iban,
      account_number: r.data.account_number ?? null,
      swift: r.data.swift ?? null,
      account_name: r.data.account_name,
    })),
  banks: () => http.get<Bank[]>(`${base}/banks`).then((r) => r.data),
  bankChanges: (supplierId: string) => http.get<BankChange[]>(`${base}/suppliers/${supplierId}/bank-changes`).then((r) => r.data),
  askBankChange: (supplierId: string, data: SupplierBank) =>
    http.post<BankChange>(`${base}/suppliers/${supplierId}/bank-changes`, data).then((r) => r.data),
  decideBankChange: (id: string, approve: boolean, note?: string) =>
    http.post<BankChange>(`${base}/bank-changes/${id}/decide`, { approve, note }).then((r) => r.data),
  cancelBankChange: (id: string) => http.post<BankChange>(`${base}/bank-changes/${id}/cancel`).then((r) => r.data),

  landedCosts: (query: Query) => http.get<Paged<LandedCost>>(`${base}/landed-costs`, { params: clean(query) }).then((r) => r.data),
  landedCost: (id: string) => http.get<LandedCostDetail>(`${base}/landed-costs/${id}`).then((r) => r.data),
  createLandedCost: (data: Record<string, unknown>) => http.post<LandedCostDetail>(`${base}/landed-costs`, data).then((r) => r.data),
}
