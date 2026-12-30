export interface Named {
  id: string
  name_en: string
  name_ar: string | null
}

export interface ContractSalary {
  basic: string
  housing: string
  housing_in_kind: boolean
  transport: string
  allowances?: { allowance_type_id: string; name_en: string; name_ar: string | null; amount: string }[]
  actual_wage: string | null
  gross: string | null
  gosi_wage: string | null
}

export interface Contract {
  id: string
  type: 'fixed' | 'indefinite'
  starts_on: string
  ends_on: string | null
  probation_days: number
  annual_leave_days: number
  weekly_days: number
  daily_hours: number
  qiwa_number: string | null
  notes: string | null
  salary: ContractSalary | null
}

export interface EmployeeDocument {
  id: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null }
  type: string
  number: string | null
  issued_on: string | null
  expires_on: string | null
  days_left: number | null
  has_file: boolean
  file_name: string | null
  notes: string | null
}

export type EmployeeStatus = 'probation' | 'active' | 'notice' | 'left'

export interface Employee {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  gender: 'female' | 'male'
  birth_date: string | null
  marital_status: string | null
  nationality: string
  is_saudi: boolean
  id_type: string
  id_number: string | null
  mobile: string | null
  email: string | null
  address: string | null
  emergency_name: string | null
  emergency_phone: string | null
  branch_id: string
  branch?: Named | null
  department_id: string | null
  department?: Named | null
  position_id: string | null
  position?: Named | null
  manager_id: string | null
  manager?: Named | null
  hired_on: string
  service_years: number
  status: EmployeeStatus
  left_on: string | null
  employment_type: string
  payment_method: 'bank' | 'cash'
  bank_name: string | null
  iban: string | null
  gosi_number: string | null
  gosi_registered_on: string | null
  gosi_scheme: string
  ramadan_hours: boolean
  notes: string | null
  user?: { id: string; name: string; email: string } | null
  staff_member?: Named | null
  contract?: Contract | null
  contracts?: Contract[]
  documents?: EmployeeDocument[]
  separations?: { id: string; reason: string; last_day: string; status: string }[]
  work_schedule_id?: string | null
  device_user_id?: string | null
}

export interface EmployeeOption {
  id: string
  code: string
  name_en: string
  name_ar: string | null
  branch_id: string
  user_id: string | null
}

export interface Settlement {
  id?: string
  employee_id: string
  reason: string
  notice_on: string | null
  last_day: string
  service_years: string | number
  wage: string | number
  award_full: string | number
  award_fraction: string | number
  award: string | number
  leave_days: string | number
  leave_pay: string | number
  salary_days: string | number
  salary_due: string | number
  notice_pay: string | number
  compensation: string | number
  other_earnings: string | number
  loans: string | number
  /** Deductions (custody damage, lost assets) payroll has not taken yet. */
  charges?: string | number
  other_deductions: string | number
  net: string | number
  breakdown: {
    article: string
    excluded_days: number
    /** Months before the last with no payroll in the system: not added, for HR to check. */
    months_without_payroll?: number
    notice: { required: number; given: number; missing: number } | null
    basic: string
    contract_type: string
  } | null
  status?: 'draft' | 'approved' | 'paid'
  notes?: string | null
  employee?: {
    id: string
    code: string
    name_en: string
    name_ar: string | null
    hired_on: string
    id_number: string | null
    nationality: string
    position: { name_en: string; name_ar: string | null } | null
    department: { name_en: string; name_ar: string | null } | null
    company: { legal_name_en: string; legal_name_ar: string | null } | null
  }
}

export interface Letter {
  id: string
  code: string
  type: string
  addressed_to: string | null
  language: 'ar' | 'en'
  show_salary: boolean
  status: 'pending' | 'issued' | 'rejected'
  note: string | null
  created_at: string | null
  decided_at: string | null
  employee: {
    id: string
    code: string
    name_en: string
    name_ar: string | null
    nationality: string
    id_type: string
    id_number: string | null
    hired_on: string
    left_on: string | null
    status: string
    position: { name_en: string; name_ar: string | null } | null
    department: { name_en: string; name_ar: string | null } | null
  }
  company: { legal_name_en: string; legal_name_ar: string | null; cr_number: string | null; vat_number: string | null } | null
  salary: { basic: string; housing: string | null; housing_in_kind: boolean; transport: string; other: string; total: string } | null
}

export interface AttendanceDay {
  id: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null }
  date: string
  status: 'present' | 'absent' | 'incomplete' | 'rest' | 'holiday' | 'leave'
  leave_type: string | null
  starts_at: string | null
  ends_at: string | null
  expected_minutes: number
  first_in: string | null
  last_out: string | null
  worked_minutes: number
  late_minutes: number
  early_minutes: number
  overtime_minutes: number
  approved_overtime: number | null
  is_ramadan: boolean
  excused: boolean
  note: string | null
}

export interface LeaveType {
  id: string
  key: string | null
  name_en: string
  name_ar: string | null
  pay: 'full' | 'unpaid' | 'sick'
  max_days: number | null
  gender?: string | null
  requires_attachment: boolean
  once_per_employment?: boolean
  min_service_days?: number
  is_active?: boolean
  used_this_year?: number
}

export interface LeaveRequest {
  id: string
  code: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null }
  leave_type_id: string
  leave_type?: { id: string; key: string | null; name_en: string; name_ar: string | null }
  starts_on: string
  ends_on: string
  days: string
  reason: string | null
  attachment_name: string | null
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  decision_note: string | null
}

export interface LeaveBalances {
  annual: { entitlement: number; earned: number; taken: number; adjusted: number; booked: number; balance: number }
  sick_last_year: number
  types: LeaveType[]
}

export interface PayslipLine {
  kind: 'earning' | 'deduction'
  code: string
  label_en: string
  label_ar: string
  amount: string
  note: string | null
}

export interface Payslip {
  id: string
  payroll_run_id: string
  employee_id: string
  employee: {
    code: string
    name_en: string
    name_ar: string | null
    id_number: string | null
    nationality: string
    branch: { name_en: string; name_ar: string | null } | null
    department: { name_en: string; name_ar: string | null } | null
    position: { name_en: string; name_ar: string | null } | null
    payment_method: string
    bank_name: string | null
    iban: string | null
    gosi_scheme: string
    hired_on: string
  }
  paid_days: string
  basic: string
  housing: string
  transport: string
  other_allowances: string
  overtime_hours: string
  overtime: string
  commission: string
  additions: string
  gross: string
  absence_days: string
  absence: string
  unpaid_leave_days: string
  unpaid_leave: string
  sick_leave: string
  lateness: string
  gosi_wage: string
  gosi_employee: string
  gosi_employer: string
  loans: string
  other_deductions: string
  deductions: string
  net: string
  lines?: PayslipLine[]
  warnings: string[] | null
  run?: { id: string; code: string; month: string; payment_date: string; status: string }
  company?: { legal_name_en: string; legal_name_ar: string | null; cr_number: string | null } | null
}

export interface PayrollRun {
  id: string
  code: string
  month: string
  branch_id: string | null
  branch?: Named | null
  payment_date: string
  include_commission: boolean
  status: 'draft' | 'approved' | 'paid'
  employees: number
  gross: string
  deductions: string
  net: string
  gosi_employer: string
  notes: string | null
  payslips?: Payslip[]
}

export interface Loan {
  id: string
  code: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null }
  type: 'advance' | 'loan'
  amount: string
  instalment: string
  first_month: string
  reason: string | null
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  repayments_sum_amount?: string | null
  outstanding?: string
}

export interface PayItem {
  id: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null }
  month: string
  kind: 'addition' | 'deduction'
  category: string
  amount: string
  description: string | null
  payslip_id: string | null
}

export interface WorkSchedule {
  id: string
  name_en: string
  name_ar: string | null
  days: Record<string, { start: string; end: string; break?: number } | null>
  grace_minutes: number
  is_default: boolean
}

export interface ChecklistItem {
  id: string
  checklist_id: string
  title_en: string
  title_ar: string | null
  owner: 'hr' | 'it' | 'finance' | 'manager' | 'admin' | 'employee'
  due_on: string | null
  done_at: string | null
  done_by?: { id: string; name: string } | null
  note: string | null
}

export interface Checklist {
  id: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null; hired_on: string; status: string }
  kind: 'onboarding' | 'offboarding'
  separation_id: string | null
  status: 'open' | 'done'
  items?: ChecklistItem[]
  items_count?: number
  done_count?: number
  next_due?: string | null
  created_at: string
}

export interface ChecklistTemplate {
  id: string
  kind: 'onboarding' | 'offboarding'
  name_en: string
  name_ar: string | null
  is_default: boolean
  items: { title_en: string; title_ar?: string | null; owner: string; due_days: number; applies_to?: string }[]
}

export interface Clearance {
  checklist: Checklist | null
  /** final: company assets still held, which stop approval and payment with no override. */
  items: { key: string; label_en: string; label_ar: string; detail: string | null; blocking: boolean; final?: boolean }[]
  blocking: number
  open_tasks: number
}

export interface Disciplinary {
  id: string
  code: string
  employee_id: string
  employee?: {
    id: string
    code: string
    name_en: string
    name_ar: string | null
    id_number?: string | null
    position?: { name_en: string; name_ar: string | null } | null
  }
  violation: string
  details: string | null
  occurred_on: string
  discovered_on: string
  action: string
  days: string | null
  amount: string | null
  hearing_on: string | null
  employee_statement: string | null
  status: 'draft' | 'issued' | 'acknowledged' | 'cancelled'
  issued_on: string | null
  acknowledged_at: string | null
  employee_comment: string | null
  previous_12_months?: number
}

export interface HrRequest {
  id: string
  code: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null; nationality?: string }
  type: 'exit_reentry' | 'final_exit' | 'iqama_renewal' | 'profile_update' | 'other'
  details: Record<string, unknown> & { changes?: Record<string, string>; before?: Record<string, string | null> }
  note: string | null
  status: 'pending' | 'approved' | 'rejected' | 'done' | 'cancelled'
  decision_note: string | null
  created_at: string
}

export interface ExitInterview {
  id: string
  separation_id: string
  employee_id: string
  employee?: { id: string; code: string; name_en: string; name_ar: string | null; hired_on: string; position?: Named | null }
  separation?: { id: string; reason: string; last_day: string; status: string }
  reasons: string[] | null
  ratings: Record<string, number> | null
  would_rejoin: boolean | null
  would_recommend: boolean | null
  liked_most: string | null
  improve: string | null
  comments: string | null
  hr_notes?: string | null
  held_on: string | null
  filled_by: 'hr' | 'employee'
  status: 'draft' | 'completed'
  completed_at: string | null
}
