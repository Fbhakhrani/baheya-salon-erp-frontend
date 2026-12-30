import { http } from '@/app/http'

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense'
export const ACCOUNT_TYPES: AccountType[] = ['asset', 'liability', 'equity', 'income', 'expense']

export type PartyType = 'client' | 'supplier' | 'employee' | 'staff'
export interface JournalParty {
  id: string
  name_en: string
  name_ar: string
  code: string | null
  mobile: string | null
}

export interface Account {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  type: AccountType
  parent_id: string | null
  is_group: boolean
  key: string | null
  description: string | null
  is_active: boolean
  balance: string
  used: boolean
}

export interface Paged<T> {
  data: T[]
  current_page: number
  last_page: number
  total: number
  per_page: number
  from: number | null
  to: number | null
}

export interface Named {
  id: string
  name_en: string
  name_ar: string | null
}

export interface JournalEntry {
  id: string
  code: string
  date: string
  kind: 'auto' | 'manual' | 'opening' | 'reversal'
  source_type: string | null
  source_id: string | null
  reference: string | null
  memo: string | null
  total: string
  branch: Named | null
  reverses_id: string | null
  reversed_by_id: string | null
}

export interface JournalLine {
  id: string
  account_id: string
  debit: string
  credit: string
  memo: string | null
  party_type: string | null
  party_id: string | null
  party_name: { en: string; ar: string } | null
  account: { id: string; code: string; name_en: string; name_ar: string | null; type: AccountType }
  branch_id: string | null
  branch: Named | null
  cost_center_id: string | null
  cost_center: (Named & { code: string | null }) | null
}

export interface JournalDetail extends JournalEntry {
  lines: JournalLine[]
  creator: { id: string; name: string } | null
  reverses: string | null
  reversed_by: string | null
  created_at: string
}

export interface Supplier {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  vat_number: string | null
  cr_number: string | null
  mobile: string | null
  email: string | null
  address: string | null
  default_account_id: string | null
  payment_days: number | null
  currency?: string
  notes: string | null
  is_active: boolean
  balance: string
  /** The most paid to them in that period (SAR) before a payment needs an approved request; null: no limit. */
  limit_daily?: string | null
  limit_weekly?: string | null
  limit_monthly?: string | null
  limit_yearly?: string | null
}

/** The periods a supplier's payment limits cover: the day, the week (Sunday to Saturday), the month and the year. */
export const PAYMENT_LIMITS = ['daily', 'weekly', 'monthly', 'yearly'] as const

export interface BillLine {
  id?: string
  account_id: string
  description: string | null
  amount: string
  vat_rate: string
  vat_treatment?: 'standard' | 'zero' | 'exempt' | 'out_of_scope'
  vat: string
  account?: { id: string; code: string; name_en: string; name_ar: string | null }
}

export interface BillPayment {
  id: string
  date: string
  amount: string
  reference: string | null
  account: { id: string; code: string; name_en: string; name_ar: string | null }
}

export interface Bill {
  id: string
  code: string
  number: string | null
  supplier_id: string
  currency?: string
  exchange_rate?: string
  branch_id: string | null
  bill_date: string
  due_date: string | null
  status: 'draft' | 'posted' | 'cancelled'
  subtotal: string
  vat: string
  total: string
  paid: string
  notes: string | null
  kind?: 'bill' | 'debit_note'
  source_type?: string | null
  source_id?: string | null
  supplier: { id: string; code: string; name_en: string; name_ar: string | null }
}

export interface BillDetail extends Bill {
  lines: BillLine[]
  payments: BillPayment[]
  balance: string
  payment_status: 'unpaid' | 'partly_paid' | 'paid'
  entry: { id: string; code: string } | null
  /** Set against it by supplier payments or debit notes (or, for a debit note, the bills it settled). */
  allocations?: {
    id: string
    date: string
    amount: string
    bill_id: string
    bill_code: string
    supplier_payment_id: string | null
    payment_code: string | null
    debit_note_id: string | null
    debit_note_code: string | null
  }[]
  source?: { id: string; code: string; type?: string } | null
}

export interface BillInput {
  supplier_id: string
  branch_id?: string | null
  number?: string | null
  bill_date: string
  due_date?: string | null
  notes?: string | null
  lines: { account_id: string; description?: string | null; amount: number; vat_rate?: number; vat?: number | null }[]
  post?: boolean
  pay_from?: string | null
  duplicate_reason?: string | null
}

export interface Overview {
  cash: { key: string; balance: string }[]
  receivable: string
  payable: string
  vat_due: string
  client_balances: string
  suspense: string
  months: { month: string; income: string; expenses: string; profit: string }[]
  lock_date: string | null
  start_date: string | null
  entries: number
  last_entry: string | null
}

export interface ReportAccount {
  account_id: string
  code: string
  name_en: string
  name_ar: string | null
  type: AccountType
  is_group: boolean
  key: string | null
}

export interface TrialRow extends ReportAccount {
  opening_debit: string
  opening_credit: string
  debit: string
  credit: string
  closing_debit: string
  closing_credit: string
}

export interface TrialBalance {
  from: string
  to: string
  data: TrialRow[]
  totals: Omit<TrialRow, keyof ReportAccount>
}

export interface LedgerRow {
  id: string
  date: string
  entry_id: string
  code: string
  reference: string | null
  memo: string | null
  source_type: string | null
  source_id: string | null
  kind: string
  party: { en: string; ar: string } | null
  debit: string
  credit: string
  balance: string
}

export interface LedgerReport {
  account: ReportAccount
  from: string
  to: string
  opening: string
  closing: string
  debit: string
  credit: string
  data: LedgerRow[]
  count: number
  page: number
  last_page: number
}

export interface TreeRow extends Partial<ReportAccount> {
  code: string
  name_en: string
  name_ar: string | null
  depth: number
  amount: string
}

export interface Tree {
  rows: TreeRow[]
  total: string
}

export interface ProfitLossFigures {
  income: string
  expenses: string
  profit: string
  cost_of_sales: string
  gross_profit: string
  sections: { income: Tree; expense: Tree }
}

export interface ProfitLoss extends ProfitLossFigures {
  from: string
  to: string
  compare: ProfitLossFigures | null
}

export interface BalanceSheet {
  date: string
  sections: { asset: Tree; liability: Tree; equity: Tree }
  liabilities_and_equity: string
  balanced: boolean
}

export interface VatReturn {
  from: string
  to: string
  sales_standard: string
  sales_standard_vat: string
  sales_zero: string
  sales_total: string
  purchases_standard: string
  purchases_standard_vat: string
  purchases_zero: string
  purchases_exempt?: string
  purchases_total: string
  net_vat: string
}

/** An account and an amount, as the cash flow statement lists them. */
export interface AccountAmount {
  account_id: string | null
  code: string
  name_en: string
  name_ar: string | null
  amount: string
}

export interface CashFlowSection {
  lines: AccountAmount[]
  total: string
}

export interface CashFlow {
  from: string
  to: string
  profit: string
  depreciation: string
  operating: CashFlowSection
  investing: CashFlowSection
  financing: CashFlowSection
  net_change: string
  opening_cash: string
  closing_cash: string
  unexplained: string
  cash_accounts: { account_id: string; code: string; name_en: string; name_ar: string | null }[]
}

export interface EquityColumn {
  account_id: string | null
  code: string
  name_en: string
  name_ar: string | null
  opening: string
  profit: string
  added: string
  withdrawn: string
  closing: string
}

export interface EquityChanges {
  from: string
  to: string
  columns: EquityColumn[]
  totals: Record<'opening' | 'profit' | 'added' | 'withdrawn' | 'closing', string>
}

export type StatementStatus = 'open' | 'reconciled' | 'cancelled'

export interface BankStatementRow {
  id: string
  code: string
  account_id: string
  account_code: string
  account_name_en: string
  account_name_ar: string | null
  period_from: string
  period_to: string
  opening_balance: string
  closing_balance: string
  reference: string | null
  status: StatementStatus
  unmatched: number
}

export interface BankStatementLine {
  id: string
  position: number
  date: string
  description: string | null
  reference: string | null
  amount: string
  status: 'unmatched' | 'matched' | 'posted'
  posted_as: 'fee' | 'interest' | null
  journal_line_id: string | null
  book_date: string | null
  entry_id: string | null
  entry_code: string | null
  book_memo: string | null
}

export interface BookLine {
  id: string
  date: string
  code: string
  memo: string | null
  amount: string
}

export interface BankStatementDetail {
  statement: {
    id: string
    code: string
    account_id: string
    reference: string | null
    status: StatementStatus
    opening_balance: string
    closing_balance: string
    reconciled_at: string | null
    period_from: string
    period_to: string
    account: { id: string; code: string; name_en: string; name_ar: string | null }
  }
  lines: BankStatementLine[]
  summary: {
    lines: number
    matched: number
    unmatched: number
    lines_total: string
    statement_difference: string
    book_balance: string
    in_transit: BookLine[]
    in_transit_total: string
    unmatched_total: string
    adjusted_bank: string
    adjusted_book: string
    difference: string
  }
}

export interface StatementImport {
  account_id: string
  period_from: string
  period_to: string
  opening_balance: string
  closing_balance: string
  reference: string | null
  lines: { date: string; description: string | null; reference: string | null; amount: string }[]
}

export type AgingBucket = 'current' | 'd30' | 'd60' | 'd90' | 'over90'

export interface AgingItem {
  date: string
  due: string
  code: string
  reference: string | null
  entry_id: string
  amount: string
  open: string
  days_overdue: number
  bucket: AgingBucket
}

export interface AgingRow extends Record<AgingBucket, string> {
  party_id: string | null
  code: string | null
  name_en: string | null
  name_ar: string | null
  total: string
  advance: string
  items: AgingItem[]
}

export interface Aging {
  kind: 'receivable' | 'payable'
  date: string
  rows: AgingRow[]
  totals: Record<AgingBucket | 'total', string>
  ledger_balance: string
  agrees: boolean
}

export type GrniBucket = 'd30' | 'd60' | 'd90' | 'over90'

export interface GrniAging {
  date: string
  rows: {
    id: string
    kind: 'receipt' | 'return' | 'landed_cost'
    code: string | null
    date: string
    days: number
    bucket: GrniBucket
    supplier_id: string | null
    supplier_en: string | null
    supplier_ar: string | null
    order_id: string | null
    order_code: string | null
    receipt_id: string | null
    receipt_code: string | null
    billed: string[]
    amount: string
  }[]
  totals: Record<GrniBucket | 'total', string>
  other: { entry_id: string; code: string; date: string; memo: string | null; amount: string }[]
  other_total: string
  ledger_balance: string
  agrees: boolean
}

export interface InventoryReconciliation {
  branches: { branch_id: string | null; name_en: string | null; name_ar: string | null; stock: string; books: string; difference: string }[]
  stock: string
  books: string
  difference: string
  documents: {
    source_id: string | null
    source_type: string | null
    kind: string | null
    reference: string | null
    entry_id: string | null
    entry_code: string | null
    date: string | null
    reason: 'books_only' | 'stock_only' | 'amount'
    stock: string
    books: string
    difference: string
  }[]
  documents_count: number
}

type Query = Record<string, string | number | boolean | null | undefined>
const clean = (query: Query) => Object.fromEntries(Object.entries(query).filter(([, v]) => v !== '' && v !== null && v !== undefined))

/** Money moved between the salon's own tills, card terminals and bank accounts. */
export interface MoneyAccount {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  key: string | null
  balance: string
}

export interface AccountRef {
  id: string
  code: string
  name_en: string
  name_ar: string | null
}

export interface MoneyTransfer {
  id: string
  code: string
  date: string
  from_account: AccountRef
  to_account: AccountRef
  amount: string
  fee: string
  fee_vat: string
  received: string
  branch: Named | null
  reference: string | null
  notes: string | null
  status: 'posted' | 'cancelled'
  created_at: string
}

export interface MoneyTransferInput {
  date: string
  from_account_id: string
  to_account_id: string
  amount: string
  fee: string
  fee_vat: string
  branch_id: string | null
  reference: string | null
  notes: string | null
}

/** A cost center: a department (named in HR) or one accounting adds. */
export interface CostCenter {
  id: string
  code: string | null
  name_en: string
  name_ar: string | null
  department_id: string | null
  is_active: boolean
  used?: boolean
}

/** A service paid at one branch and given at another. */
export interface BranchMove {
  id: string
  date: string
  /** Income before VAT: what the selling branch owes (it keeps and pays the VAT) */
  amount: string
  commission: string
  from_branch_id: string
  to_branch_id: string
  settlement_id: string | null
  settlement_code: string | null
  invoice_id: string
  invoice_code: string
  appointment_id: string
  appointment_code: string
  service_en: string
  service_ar: string | null
  client: string
}

/** What two branches owe each other on the open moves, netted. */
export interface BranchBalance {
  branch_a: string
  branch_b: string
  a_owes: string
  b_owes: string
  count: number
  payer: string
  payee: string
  net: string
}

/** An asset in the register, with what is depreciated and what it is still worth in the books. */
/** An asset taken out of use: sold (price, VAT and where the money went) or not. */
export interface AssetDisposal {
  date: string
  sale_price: string | null
  sale_vat: string | null
  sale_account_id: string | null
  branch_id: string | null
  notes: string | null
  /** Lost: no sale; may still be with the employee who held it. */
  lost?: boolean
  /** Lost while held: written off, or charged to her (when the business allows it). */
  handling?: 'write_off' | 'charge' | null
  charge_amount?: string | null
  months?: number | null
}

/** A kind of asset: the account its assets are carried in and how long they are used. */
export interface AssetCategory {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  account_id: string
  useful_life_months: number
  is_active: boolean
  account?: AccountRef | null
}

/** Someone or somewhere an asset can be: an employee or a warehouse. */
interface Holder {
  id: string
  code?: string
  name_en: string
  name_ar: string | null
  branch_id?: string | null
}

export interface FixedAsset {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  serial_number: string | null
  location: string | null
  category_id: string | null
  /** Where it is kept, when no employee holds it. */
  warehouse_id: string | null
  employee_id: string | null
  account_id: string
  branch_id: string | null
  cost_center_id: string | null
  cost: string
  salvage: string
  in_service_on: string
  useful_life_months: number
  reference: string | null
  notes: string | null
  /** returned: sent back to the supplier. */
  status: 'active' | 'disposed' | 'returned'
  disposed_on: string | null
  /** What it was sold for, before VAT, and the VAT charged (0.00 when not sold). */
  sale_price: string
  sale_vat: string
  sale_account_id: string | null
  disposal_notes: string | null
  /** Disposed of as lost. */
  lost: boolean
  account: AccountRef | null
  branch: Named | null
  cost_center: Named | null
  category: (Named & { code: string }) | null
  warehouse: Holder | null
  employee: Holder | null
  /** Bought on a receipt (returned to the supplier rather than deleted). */
  bought: boolean
  /** With what big repairs added to its cost and life. */
  total_cost: string
  life_months: number
  monthly: string
  depreciated: string
  book_value: string
  due_this_month: string
  /** Its open maintenance: reported (waiting for approval) or approved (being repaired). */
  maintenance: 'reported' | 'approved' | null
}

/** Handed to an employee, given back into a warehouse, or moved between warehouses. */
export type AssetMoveMode = 'assign' | 'return' | 'move'

/** A handover, return or move of an asset. */
export interface AssetMovement {
  id: string
  code: string
  moved_on: string
  kind: 'assign' | 'return' | 'move'
  from_branch_id: string | null
  to_branch_id: string | null
  condition: string | null
  notes: string | null
  from_employee: Holder | null
  to_employee: Holder | null
  from_warehouse: Holder | null
  to_warehouse: Holder | null
  from_branch: Named | null
  to_branch: Named | null
  created_at: string
}

/** One asset's page: its row, the receipt it came on, every movement and the depreciation booked. */
export interface FixedAssetDetail extends FixedAsset {
  receipt: { id: string; code: string; document_date: string; supplier: string | null; reference: string | null } | null
  movements: AssetMovement[]
  depreciation: { id: string; code: string; date: string; amount: string; branch_id: string | null }[]
  company: { legal_name_en: string; legal_name_ar: string | null; cr_number: string | null } | null
  improvements: { date: string; amount: string; months: number }[]
  maintenance_jobs: AssetMaintenanceRow[]
  service_plans: ServicePlan[]
  can_report: boolean
  can_approve: boolean
  lost_by: Holder | null
  charges: AssetChargeRow[]
  /** Lost assets can be charged to the employee who held them (a setting). */
  charges_allowed: boolean
}

/** A lost asset charged to the salary of the employee who held it. */
export interface AssetChargeRow {
  id: string
  code: string
  amount: string
  months: number
  status: 'pending' | 'approved' | 'rejected'
  decision_note: string | null
  first_month: string | null
  employee: Holder | null
  requested_by: string | null
  decided_by: string | null
  can_decide: boolean
}

export type MaintenanceStatus = 'reported' | 'approved' | 'completed' | 'rejected' | 'cancelled'
export type MaintenanceTreatment = 'expense' | 'capitalise'

/** A maintenance job as the asset page lists it. */
export interface AssetMaintenanceRow {
  id: string
  code: string
  kind: 'repair' | 'service'
  problem: string
  urgency: 'normal' | 'urgent'
  status: MaintenanceStatus
  treatment: MaintenanceTreatment | null
  life_added_months: number
  handler: 'supplier' | 'internal' | null
  reported_on: string
  completed_on: string | null
  supplier: Named | null
  cost: string
}

/** Regular servicing of an asset. */
export interface ServicePlan {
  id: string
  title: string
  every_months: number
  next_due_on: string
  is_active: boolean
}

/** A maintenance job in the list. */
export interface MaintenanceJob {
  id: string
  code: string
  kind: 'repair' | 'service'
  problem: string
  urgency: 'normal' | 'urgent'
  status: MaintenanceStatus
  fixed_asset_id: string
  reported_on: string
  expected_on: string | null
  completed_on: string | null
  reported_by: string | null
  /** Who did it in-house: an employee, or a name. */
  technician: string | null
  supplier: Named | null
  cost: string
  asset: Holder & { serial_number: string | null; status: string; branch: Named | null; employee: Holder | null; category: Named | null }
}

/** One maintenance job with what can be done with it. */
export interface MaintenanceDetail extends MaintenanceJob {
  decision_note: string | null
  work_done: string | null
  treatment: MaintenanceTreatment | null
  life_added_months: number
  handler: 'supplier' | 'internal' | null
  supplier_id: string | null
  technician_employee_id: string | null
  technician_name: string | null
  decided_by: string | null
  decided_at: string | null
  plan: { id: string; title: string; every_months: number; next_due_on: string } | null
  bills: {
    id: string
    code: string
    number: string | null
    bill_date: string
    subtotal: string
    vat: string
    total: string
    paid: string
    status: string
    currency: string
  }[]
  can_approve: boolean
  /** Approve a reported problem: someone other than its reporter, unless an Owner. */
  can_approve_report: boolean
  can_cancel: boolean
  can_see_asset: boolean
  suppliers: (Named & { code: string })[]
}

export interface MaintenanceList {
  data: MaintenanceJob[]
  counts: Partial<Record<MaintenanceStatus, number>>
  can_report: boolean
  can_plan: boolean
  categories: (Named & { code: string })[]
}

export type AssetRequestStatus = 'pending' | 'approved' | 'fulfilled' | 'rejected' | 'cancelled'

/** An employee asking for an available asset or a new one. */
export interface AssetRequest {
  id: string
  code: string
  kind: 'existing' | 'new'
  description: string | null
  reason: string
  status: AssetRequestStatus
  decision_note: string | null
  created_at: string
  employee: (Holder & { branch?: Named | null }) | null
  category: Named | null
  asset: (Holder & { serial_number: string | null }) | null
}

/** What the signed-in employee holds, can ask for, and has asked for. */
export interface MyAssets {
  held: (Holder & {
    serial_number: string | null
    category: Named | null
    maintenance: { id: string; code: string; status: MaintenanceStatus } | null
    /** The last problem she reported on it, when it was turned down. */
    rejected: { id: string; code: string; decision_note: string | null; decided_at: string | null } | null
  })[]
  available: (Holder & { category: Named | null; warehouse: Named | null })[]
  categories: Named[]
  requests: AssetRequest[]
}

export type FixedAssetInput = Pick<
  FixedAsset,
  | 'name_en'
  | 'name_ar'
  | 'serial_number'
  | 'location'
  | 'category_id'
  | 'account_id'
  | 'branch_id'
  | 'cost_center_id'
  | 'cost'
  | 'salvage'
  | 'in_service_on'
  | 'useful_life_months'
  | 'reference'
  | 'notes'
>

/** What one branch owes another in the books (Inter-branch balances), netted both ways. */
export interface BranchOwed {
  payer: string
  payee: string
  net: string
}

export interface BranchSettlement {
  id: string
  code: string
  date: string
  from_branch_id: string
  to_branch_id: string
  from_account_id: string
  to_account_id: string
  amount: string
  reference: string | null
  notes: string | null
  status: 'posted' | 'cancelled'
  created_by_name?: string | null
  moves?: number
}

export const accountingApi = {
  overview: () => http.get<Overview>('/accounting/overview').then((r) => r.data),
  settings: () => http.get<{ lock_date: string | null; start_date: string | null }>('/accounting/settings').then((r) => r.data),
  saveSettings: (data: { lock_date?: string | null; start_date?: string | null }) =>
    http.patch<{ lock_date: string | null; start_date: string | null }>('/accounting/settings', data).then((r) => r.data),
  catchUp: () => http.post('/accounting/catch-up'),

  accounts: (query: Query = {}) => http.get<{ data: Account[] }>('/accounting/accounts', { params: clean(query) }).then((r) => r.data.data),
  createAccount: (data: Partial<Account>) => http.post<Account>('/accounting/accounts', data).then((r) => r.data),
  updateAccount: (id: string, data: Partial<Account>) => http.patch<Account>(`/accounting/accounts/${id}`, data).then((r) => r.data),
  deleteAccount: (id: string) => http.delete(`/accounting/accounts/${id}`),

  journals: (query: Query) => http.get<Paged<JournalEntry>>('/accounting/journals', { params: clean(query) }).then((r) => r.data),
  journal: (id: string) => http.get<JournalDetail>(`/accounting/journals/${id}`).then((r) => r.data),
  createJournal: (data: {
    date: string
    kind: 'manual' | 'opening'
    branch_id?: string | null
    reference?: string | null
    memo?: string | null
    lines: {
      account_id: string
      debit?: number
      credit?: number
      memo?: string | null
      branch_id?: string | null
      cost_center_id?: string | null
      party_type?: PartyType | null
      party_id?: string | null
    }[]
  }) => http.post<JournalDetail>('/accounting/journals', data).then((r) => r.data),
  reverseJournal: (id: string, data: { date?: string | null; memo?: string | null }) =>
    http.post<JournalDetail>(`/accounting/journals/${id}/reverse`, data).then((r) => r.data),

  suppliers: (query: Query) => http.get<Paged<Supplier>>('/accounting/suppliers', { params: clean(query) }).then((r) => r.data),
  supplier: (id: string) => http.get<Supplier & { bills: Bill[] }>(`/accounting/suppliers/${id}`).then((r) => r.data),
  createSupplier: (data: Partial<Supplier>) => http.post<Supplier>('/accounting/suppliers', data).then((r) => r.data),
  updateSupplier: (id: string, data: Partial<Supplier>) => http.patch<Supplier>(`/accounting/suppliers/${id}`, data).then((r) => r.data),

  bills: (query: Query) => http.get<Paged<Bill>>('/accounting/bills', { params: clean(query) }).then((r) => r.data),
  bill: (id: string) => http.get<BillDetail>(`/accounting/bills/${id}`).then((r) => r.data),
  createBill: (data: BillInput) => http.post<BillDetail>('/accounting/bills', data).then((r) => r.data),
  updateBill: (id: string, data: Partial<BillInput>) => http.patch<BillDetail>(`/accounting/bills/${id}`, data).then((r) => r.data),
  postBill: (id: string) => http.post<BillDetail>(`/accounting/bills/${id}/post`).then((r) => r.data),
  cancelBill: (id: string) => http.post<BillDetail>(`/accounting/bills/${id}/cancel`).then((r) => r.data),
  payBill: (
    id: string,
    data: {
      date: string
      account_id: string
      amount: number
      reference?: string | null
      exchange_rate?: string | null
      duplicate_reason?: string | null
      branch_id?: string | null
    },
  ) => http.post<BillDetail>(`/accounting/bills/${id}/payments`, data).then((r) => r.data),
  unpayBill: (id: string, payment: string) => http.delete<BillDetail>(`/accounting/bills/${id}/payments/${payment}`).then((r) => r.data),

  transfers: (query: Query) => http.get<Paged<MoneyTransfer>>('/accounting/transfers', { params: clean(query) }).then((r) => r.data),
  moneyAccounts: () => http.get<{ data: MoneyAccount[] }>('/accounting/transfers/accounts').then((r) => r.data.data),
  createTransfer: (data: MoneyTransferInput) => http.post<MoneyTransfer>('/accounting/transfers', data).then((r) => r.data),
  cancelTransfer: (id: string) => http.post<MoneyTransfer>(`/accounting/transfers/${id}/cancel`).then((r) => r.data),

  trialBalance: (query: Query) => http.get<TrialBalance>('/accounting/reports/trial-balance', { params: clean(query) }).then((r) => r.data),
  ledger: (query: Query) => http.get<LedgerReport>('/accounting/reports/ledger', { params: clean(query) }).then((r) => r.data),
  profitLoss: (query: Query) => http.get<ProfitLoss>('/accounting/reports/profit-loss', { params: clean(query) }).then((r) => r.data),
  balanceSheet: (query: Query) => http.get<BalanceSheet>('/accounting/reports/balance-sheet', { params: clean(query) }).then((r) => r.data),
  vatReturn: (query: Query) => http.get<VatReturn>('/accounting/reports/vat-return', { params: clean(query) }).then((r) => r.data),
  cashFlow: (query: Query) => http.get<CashFlow>('/accounting/reports/cash-flow', { params: clean(query) }).then((r) => r.data),
  aging: (query: Query) => http.get<Aging>('/accounting/reports/aging', { params: clean(query) }).then((r) => r.data),
  grniAging: (query: Query) => http.get<GrniAging>('/accounting/reports/grni-aging', { params: clean(query) }).then((r) => r.data),
  inventoryReconciliation: (query: Query) =>
    http.get<InventoryReconciliation>('/accounting/reports/inventory-reconciliation', { params: clean(query) }).then((r) => r.data),
  equityChanges: (query: Query) =>
    http.get<EquityChanges>('/accounting/reports/equity-changes', { params: clean(query) }).then((r) => r.data),

  journalParties: (type: PartyType, q: string) =>
    http.get<{ data: JournalParty[] }>('/accounting/journal-parties', { params: { type, q } }).then((r) => r.data.data),
  /** Cash and bank accounts a bill can be paid from. */
  payAccounts: () => http.get<{ data: { id: string }[] }>('/accounting/pay-accounts').then((r) => r.data.data.map((a) => a.id)),
  fixedAssets: () =>
    http.get<{ data: FixedAsset[]; accounts: AccountRef[]; categories: AssetCategory[] }>('/accounting/fixed-assets').then((r) => r.data),
  fixedAsset: (id: string) => http.get<{ data: FixedAssetDetail }>(`/accounting/fixed-assets/${id}`).then((r) => r.data.data),
  assignAsset: (id: string, data: { employee_id: string; date: string; condition: string | null; notes: string | null }) =>
    http.post(`/accounting/fixed-assets/${id}/assign`, data),
  takeBackAsset: (id: string, data: { warehouse_id: string; date: string; condition: string | null; notes: string | null }) =>
    http.post(`/accounting/fixed-assets/${id}/take-back`, data),
  moveAsset: (id: string, data: { warehouse_id: string; date: string; notes: string | null }) =>
    http.post(`/accounting/fixed-assets/${id}/move`, data),
  assetCategories: () => http.get<{ data: AssetCategory[] }>('/accounting/asset-categories').then((r) => r.data.data),
  saveAssetCategory: (data: Omit<AssetCategory, 'id' | 'account'>, id?: string) =>
    (id ? http.put(`/accounting/asset-categories/${id}`, data) : http.post('/accounting/asset-categories', data)).then(
      (r) => r.data.data as AssetCategory,
    ),
  assetRequests: (status?: AssetRequestStatus) =>
    http.get<{ data: AssetRequest[] }>('/accounting/asset-requests', { params: { status } }).then((r) => r.data.data),
  decideAssetRequest: (
    id: string,
    data: { status: 'approved' | 'rejected'; note: string | null; date: string; condition: string | null },
  ) => http.post(`/accounting/asset-requests/${id}/decide`, data),
  fulfilAssetRequest: (id: string, data: { fixed_asset_id: string; date: string; condition: string | null }) =>
    http.post(`/accounting/asset-requests/${id}/fulfil`, data),
  myAssets: () => http.get<MyAssets>('/me/assets').then((r) => r.data),
  requestAsset: (data: {
    kind: 'existing' | 'new'
    fixed_asset_id: string | null
    category_id: string | null
    description: string | null
    reason: string
  }) => http.post('/me/assets/requests', data),
  cancelAssetRequest: (id: string) => http.post(`/me/assets/requests/${id}/cancel`),
  maintenanceJobs: (params: { status?: string; q?: string }) =>
    http.get<MaintenanceList>('/asset-maintenance', { params }).then((r) => r.data),
  maintenanceJob: (id: string) => http.get<{ data: MaintenanceDetail }>(`/asset-maintenance/${id}`).then((r) => r.data.data),
  maintainableAssets: (q: string) =>
    http
      .get<{ data: (Holder & { serial_number: string | null; branch: Named | null })[] }>('/asset-maintenance/assets', { params: { q } })
      .then((r) => r.data.data),
  reportProblem: (data: { fixed_asset_id: string; problem: string; urgency: 'normal' | 'urgent' }) =>
    http.post<{ data: { id: string; code: string } }>('/asset-maintenance', data).then((r) => r.data.data),
  approveMaintenance: (
    id: string,
    data: {
      handler: 'supplier' | 'internal'
      supplier_id: string | null
      technician_employee_id: string | null
      technician_name: string | null
      expected_on: string | null
      note: string | null
    },
  ) => http.post(`/asset-maintenance/${id}/approve`, data),
  rejectMaintenance: (id: string, note: string) => http.post(`/asset-maintenance/${id}/reject`, { note }),
  cancelMaintenance: (id: string) => http.post(`/asset-maintenance/${id}/cancel`),
  completeMaintenance: (
    id: string,
    data: {
      completed_on: string
      work_done: string
      treatment: MaintenanceTreatment
      life_added_months: number | null
      handler: 'supplier' | 'internal' | null
      supplier_id: string | null
      technician_employee_id: string | null
      technician_name: string | null
    },
  ) => http.post(`/asset-maintenance/${id}/complete`, data),
  addMaintenanceBill: (
    id: string,
    data: { supplier_id: string; number: string | null; bill_date: string; amount: string; vat_rate: number },
  ) => http.post(`/asset-maintenance/${id}/bills`, data),
  saveServicePlan: (
    data: { title: string; every_months: number; next_due_on: string; is_active?: boolean },
    assetId: string,
    planId?: string,
  ) => (planId ? http.put(`/asset-service-plans/${planId}`, data) : http.post(`/fixed-assets/${assetId}/service-plans`, data)),
  removeServicePlan: (planId: string) => http.delete(`/asset-service-plans/${planId}`),
  decideAssetCharge: (id: string, data: { approve: boolean; note: string | null; amount: string | null; months: number | null }) =>
    http.post(`/asset-charges/${id}/decide`, data),
  planCategoryService: (data: { category_id: string; title: string; every_months: number; next_due_on: string }) =>
    http.post<{ created: number }>('/asset-service-plans/category', data).then((r) => r.data.created),
  saveFixedAsset: (data: FixedAssetInput, id?: string) =>
    (id ? http.put(`/accounting/fixed-assets/${id}`, data) : http.post('/accounting/fixed-assets', data)).then(
      (r) => r.data.data as FixedAsset,
    ),
  disposeFixedAsset: (id: string, data: AssetDisposal) => http.post(`/accounting/fixed-assets/${id}/dispose`, data),
  deleteFixedAsset: (id: string) => http.delete(`/accounting/fixed-assets/${id}`),
  costCenters: () => http.get<{ data: CostCenter[] }>('/accounting/cost-centers').then((r) => r.data.data),
  createCostCenter: (data: Partial<CostCenter>) =>
    http.post<{ data: CostCenter }>('/accounting/cost-centers', data).then((r) => r.data.data),
  updateCostCenter: (id: string, data: Partial<CostCenter>) =>
    http.patch<{ data: CostCenter }>(`/accounting/cost-centers/${id}`, data).then((r) => r.data.data),
  deleteCostCenter: (id: string) => http.delete(`/accounting/cost-centers/${id}`),

  branchMoves: (query: Query) =>
    http
      .get<{ data: BranchMove[]; summary: BranchBalance[]; books: BranchOwed[]; branches: Named[] }>(
        '/accounting/branch-settlements/moves',
        {
          params: clean(query),
        },
      )
      .then((r) => r.data),
  branchSettlements: () => http.get<{ data: BranchSettlement[] }>('/accounting/branch-settlements').then((r) => r.data.data),
  settleBranches: (data: {
    move_ids: string[]
    date: string
    from_account_id: string | null
    to_account_id: string | null
    reference: string | null
    notes: string | null
  }) => http.post<{ data: BranchSettlement }>('/accounting/branch-settlements', data).then((r) => r.data.data),
  /** Settles an amount the books show one branch owes another, without picking services. */
  settleOwed: (data: {
    payer_branch_id: string
    payee_branch_id: string
    amount: string
    date: string
    from_account_id: string
    to_account_id: string
    reference: string | null
    notes: string | null
  }) => http.post<{ data: BranchSettlement }>('/accounting/branch-settlements', data).then((r) => r.data.data),
  cancelBranchSettlement: (id: string) =>
    http.post<{ data: BranchSettlement }>(`/accounting/branch-settlements/${id}/cancel`).then((r) => r.data.data),

  bankStatements: (query: Query = {}) =>
    http
      .get<{ data: BankStatementRow[]; accounts: (Named & { code: string })[] }>('/accounting/bank-statements', { params: clean(query) })
      .then((r) => r.data),
  bankStatement: (id: string) => http.get<BankStatementDetail>(`/accounting/bank-statements/${id}`).then((r) => r.data),
  importStatement: (data: StatementImport) => http.post<{ id: string }>('/accounting/bank-statements', data).then((r) => r.data.id),
  statementCandidates: (id: string, line: string) =>
    http.get<{ data: BookLine[] }>(`/accounting/bank-statements/${id}/lines/${line}/candidates`).then((r) => r.data.data),
  autoMatch: (id: string) => http.post<{ matched: number }>(`/accounting/bank-statements/${id}/auto-match`).then((r) => r.data.matched),
  matchLine: (id: string, line: string, journalLineId: string) =>
    http.post(`/accounting/bank-statements/${id}/lines/${line}/match`, { journal_line_id: journalLineId }),
  unmatchLine: (id: string, line: string) => http.post(`/accounting/bank-statements/${id}/lines/${line}/unmatch`),
  postLine: (id: string, line: string, as: 'fee' | 'interest') => http.post(`/accounting/bank-statements/${id}/lines/${line}/post`, { as }),
  reconcileStatement: (id: string) => http.post(`/accounting/bank-statements/${id}/reconcile`),
  reopenStatement: (id: string) => http.post(`/accounting/bank-statements/${id}/reopen`),
  cancelStatement: (id: string) => http.post(`/accounting/bank-statements/${id}/cancel`),
}
