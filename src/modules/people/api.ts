import { http } from '@/app/http'
import type {
  AttendanceDay,
  Checklist,
  ChecklistItem,
  ChecklistTemplate,
  Clearance,
  Disciplinary,
  ExitInterview,
  HrRequest,
  Contract,
  Employee,
  EmployeeDocument,
  EmployeeOption,
  LeaveBalances,
  LeaveRequest,
  LeaveType,
  Letter,
  Loan,
  Named,
  PayItem,
  Payslip,
  PayrollRun,
  Settlement,
  WorkSchedule,
} from './types'

type Data<T> = { data: T }
type Page<T> = { data: T[]; current_page: number; last_page: number; total: number }

/** Builds multipart form data, skipping empty values. */
export function formData(values: Record<string, unknown>): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined || value === '') continue
    if (value instanceof Blob) form.append(key, value)
    else if (typeof value === 'boolean') form.append(key, value ? '1' : '0')
    else if (typeof value === 'number' || typeof value === 'string') form.append(key, String(value))
    else form.append(key, JSON.stringify(value))
  }
  return form
}

/** Saves a downloaded file (CSV, CV, scan) under its name. */
export async function download(url: string, params: Record<string, unknown> = {}, fallbackName = 'file'): Promise<void> {
  const response = await http.get<Blob>(url, { params, responseType: 'blob' })
  const disposition = String(response.headers['content-disposition'] ?? '')
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(response.data)
  link.download = match?.[1] ? decodeURIComponent(match[1]) : fallbackName
  link.click()
  URL.revokeObjectURL(link.href)
}

export const hrApi = {
  async dashboard() {
    const { data } = await http.get<{
      headcount: number
      saudis: number
      saudization: number | null
      by_status: Record<string, number>
      by_branch: { name_en: string; name_ar: string | null; n: number }[]
      by_gender: Record<string, number>
      documents_expired: number
      documents_expiring: number
      probation_ending: { id: string; code: string; name_en: string; name_ar: string | null; ends_on: string }[]
      contracts_ending: { id: string; code: string; name_en: string; name_ar: string | null; ends_on: string }[]
    }>('/hr/dashboard')
    return data
  },
  async options(): Promise<EmployeeOption[]> {
    const { data } = await http.get<Data<EmployeeOption[]>>('/hr/employees/options')
    return data.data
  },
  async get(id: string): Promise<Employee> {
    const { data } = await http.get<Employee>(`/hr/employees/${id}`)
    return data
  },
  async create(input: Record<string, unknown>): Promise<Employee> {
    const { data } = await http.post<Employee>('/hr/employees', input)
    return data
  },
  async update(id: string, input: Record<string, unknown>): Promise<Employee> {
    const { data } = await http.patch<Employee>(`/hr/employees/${id}`, input)
    return data
  },
  async remove(id: string): Promise<void> {
    await http.delete(`/hr/employees/${id}`)
  },
  async addContract(id: string, input: Record<string, unknown>): Promise<Contract> {
    const { data } = await http.post<Contract>(`/hr/employees/${id}/contracts`, input)
    return data
  },
  async removeContract(id: string, contract: string): Promise<void> {
    await http.delete(`/hr/employees/${id}/contracts/${contract}`)
  },
  async saveDocument(id: string, values: Record<string, unknown>, documentId?: string): Promise<EmployeeDocument> {
    const url = documentId ? `/hr/employees/${id}/documents/${documentId}` : `/hr/employees/${id}/documents`
    const { data } = await http.post<EmployeeDocument>(url, formData(values))
    return data
  },
  async removeDocument(id: string, documentId: string): Promise<void> {
    await http.delete(`/hr/employees/${id}/documents/${documentId}`)
  },
  downloadDocument(id: string, documentId: string): Promise<void> {
    return download(`/hr/employees/${id}/documents/${documentId}/file`)
  },
  async expiring(): Promise<EmployeeDocument[]> {
    const { data } = await http.get<EmployeeDocument[]>('/hr/documents/expiring')
    return data
  },
  async list<T = Named>(kind: 'departments' | 'positions' | 'allowance-types'): Promise<T[]> {
    const { data } = await http.get<Data<T[]>>(`/hr/${kind}`)
    return data.data
  },
  async saveItem(kind: 'departments' | 'positions' | 'allowance-types', values: Record<string, unknown>, id?: string): Promise<void> {
    if (id) await http.patch(`/hr/${kind}/${id}`, values)
    else await http.post(`/hr/${kind}`, values)
  },
  async removeItem(kind: 'departments' | 'positions' | 'allowance-types', id: string): Promise<void> {
    await http.delete(`/hr/${kind}/${id}`)
  },
  async previewSettlement(id: string, input: Record<string, unknown>): Promise<Settlement> {
    const { data } = await http.post<Data<Settlement>>(`/hr/employees/${id}/separation/preview`, input)
    return data.data
  },
  async startSettlement(id: string, input: Record<string, unknown>): Promise<Settlement> {
    const { data } = await http.post<Data<Settlement>>(`/hr/employees/${id}/separation`, input)
    return data.data
  },
  async settlement(id: string): Promise<Settlement> {
    const { data } = await http.get<Data<Settlement>>(`/hr/separations/${id}`)
    return data.data
  },
  async updateSettlement(id: string, input: Record<string, unknown>): Promise<Settlement> {
    const { data } = await http.patch<Data<Settlement>>(`/hr/separations/${id}`, input)
    return data.data
  },
  async settlementAction(id: string, action: 'approve' | 'pay'): Promise<Settlement> {
    const { data } = await http.post<Data<Settlement>>(`/hr/separations/${id}/${action}`)
    return data.data
  },
  async withdrawSettlement(id: string): Promise<void> {
    await http.delete(`/hr/separations/${id}`)
  },
  async letters(params: Record<string, unknown>): Promise<Page<Letter>> {
    const { data } = await http.get<Page<Letter>>('/hr/letters', { params })
    return data
  },
  async letter(id: string): Promise<Letter> {
    const { data } = await http.get<Data<Letter>>(`/hr/letters/${id}`)
    return data.data
  },
  async writeLetter(input: Record<string, unknown>): Promise<Letter> {
    const { data } = await http.post<Data<Letter>>('/hr/letters', input)
    return data.data
  },
  async decideLetter(id: string, status: 'issued' | 'rejected', note?: string): Promise<Letter> {
    const { data } = await http.post<Data<Letter>>(`/hr/letters/${id}/decide`, { status, note })
    return data.data
  },
}

export const attendanceApi = {
  async days(params: Record<string, unknown>): Promise<AttendanceDay[]> {
    const { data } = await http.get<Data<AttendanceDay[]>>('/attendance/days', { params })
    return data.data
  },
  async summary(month: string, branchId?: string) {
    const { data } = await http.get<
      Data<
        {
          employee: { id: string; code: string; name_en: string; name_ar: string | null }
          present: number
          absent: number
          incomplete: number
          leave: number
          late_minutes: number
          early_minutes: number
          overtime_minutes: number
          approved_overtime: number
        }[]
      >
    >('/attendance/summary', { params: { month, branch_id: branchId || undefined } })
    return data.data
  },
  async updateDay(id: string, values: Partial<Pick<AttendanceDay, 'excused' | 'approved_overtime' | 'note'>>): Promise<AttendanceDay> {
    const { data } = await http.patch<AttendanceDay>(`/attendance/days/${id}`, values)
    return data
  },
  async approveOvertime(dayIds: string[], approve: boolean): Promise<void> {
    await http.post('/attendance/overtime', { day_ids: dayIds, approve })
  },
  async addPunch(employeeId: string, punchedAt: string, note: string): Promise<void> {
    await http.post(`/attendance/employees/${employeeId}/punches`, { punched_at: punchedAt, note })
  },
  async recalculate(from: string, to: string): Promise<number> {
    const { data } = await http.post<{ days: number }>('/attendance/recalculate', { from, to })
    return data.days
  },
  async import(file: File): Promise<{ imported: number; duplicates: number; errors: { row: number; message: string }[] }> {
    const { data } = await http.post('/attendance/import', formData({ file }))
    return data
  },
  async schedules(): Promise<{ data: WorkSchedule[]; standard: WorkSchedule['days'] }> {
    const { data } = await http.get<{ data: WorkSchedule[]; standard: WorkSchedule['days'] }>('/attendance/schedules')
    return data
  },
  async saveSchedule(values: Partial<WorkSchedule>, id?: string): Promise<void> {
    if (id) await http.patch(`/attendance/schedules/${id}`, values)
    else await http.post('/attendance/schedules', values)
  },
  async removeSchedule(id: string): Promise<void> {
    await http.delete(`/attendance/schedules/${id}`)
  },
  async assignSchedule(scheduleId: string | null, employeeIds: string[]): Promise<void> {
    await http.post('/attendance/schedules/assign', { work_schedule_id: scheduleId, employee_ids: employeeIds })
  },
  async holidays(year: number) {
    const { data } = await http.get<{
      data: { id: string; name_en: string; name_ar: string | null; starts_on: string; ends_on: string }[]
      ramadan: { starts_on: string; ends_on: string; daily_hours: number } | null
      suggested: { name_en: string; name_ar: string; starts_on: string; ends_on: string }[]
      suggested_ramadan: { starts_on: string; ends_on: string } | null
    }>('/attendance/holidays', { params: { year } })
    return data
  },
  async saveHoliday(values: Record<string, unknown>, id?: string): Promise<void> {
    if (id) await http.patch(`/attendance/holidays/${id}`, values)
    else await http.post('/attendance/holidays', values)
  },
  async removeHoliday(id: string): Promise<void> {
    await http.delete(`/attendance/holidays/${id}`)
  },
  async saveRamadan(values: Record<string, unknown>): Promise<void> {
    await http.post('/attendance/ramadan', values)
  },
  async devices() {
    const { data } = await http.get<
      Data<
        {
          id: string
          name: string
          serial_number: string
          branch_id: string
          branch: Named | null
          is_active: boolean
          /** The branch's internet addresses the device may send from, comma separated. */
          allowed_ips: string | null
          last_seen_at: string | null
          /** The last address a push was refused from (to add it). */
          last_refused_ip: string | null
          last_refused_at: string | null
        }[]
      >
    >('/attendance/devices')
    return data.data
  },
  async saveDevice(values: Record<string, unknown>, id?: string): Promise<void> {
    if (id) await http.patch(`/attendance/devices/${id}`, values)
    else await http.post('/attendance/devices', values)
  },
  async removeDevice(id: string): Promise<void> {
    await http.delete(`/attendance/devices/${id}`)
  },
  async locations() {
    const { data } =
      await http.get<Data<(Named & { latitude: string | null; longitude: string | null; attendance_radius: number })[]>>(
        '/attendance/locations',
      )
    return data.data
  },
  async saveLocation(branchId: string, values: Record<string, unknown>): Promise<void> {
    await http.patch(`/attendance/locations/${branchId}`, values)
  },
}

export const leaveApi = {
  async types(): Promise<LeaveType[]> {
    const { data } = await http.get<Data<LeaveType[]>>('/leave/types')
    return data.data
  },
  async saveType(values: Record<string, unknown>, id?: string): Promise<void> {
    if (id) await http.patch(`/leave/types/${id}`, values)
    else await http.post('/leave/types', values)
  },
  async requests(params: Record<string, unknown>): Promise<Page<LeaveRequest>> {
    const { data } = await http.get<Page<LeaveRequest>>('/leave/requests', { params })
    return data
  },
  async record(values: Record<string, unknown>): Promise<LeaveRequest> {
    const { data } = await http.post<LeaveRequest>('/leave/requests', formData(values))
    return data
  },
  async decide(id: string, status: 'approved' | 'rejected' | 'cancelled', note?: string): Promise<LeaveRequest> {
    const { data } = await http.post<LeaveRequest>(`/leave/requests/${id}/decide`, { status, note })
    return data
  },
  attachment(id: string): Promise<void> {
    return download(`/leave/requests/${id}/attachment`)
  },
  async balances(employeeId: string): Promise<LeaveBalances> {
    const { data } = await http.get<LeaveBalances>(`/leave/employees/${employeeId}/balances`)
    return data
  },
  async adjust(employeeId: string, values: Record<string, unknown>): Promise<void> {
    await http.post(`/leave/employees/${employeeId}/adjustments`, values)
  },
}

export const payrollApi = {
  async runs(): Promise<Page<PayrollRun>> {
    const { data } = await http.get<Page<PayrollRun>>('/payroll/runs')
    return data
  },
  async run(id: string): Promise<PayrollRun> {
    const { data } = await http.get<PayrollRun>(`/payroll/runs/${id}`)
    return data
  },
  async create(values: Record<string, unknown>): Promise<PayrollRun> {
    const { data } = await http.post<PayrollRun>('/payroll/runs', values)
    return data
  },
  async update(id: string, values: Record<string, unknown>): Promise<PayrollRun> {
    const { data } = await http.patch<PayrollRun>(`/payroll/runs/${id}`, values)
    return data
  },
  async action(id: string, action: 'recalculate' | 'approve' | 'reopen' | 'pay'): Promise<PayrollRun> {
    const { data } = await http.post<PayrollRun>(`/payroll/runs/${id}/${action}`)
    return data
  },
  async remove(id: string): Promise<void> {
    await http.delete(`/payroll/runs/${id}`)
  },
  async payslip(runId: string, id: string): Promise<Payslip> {
    const { data } = await http.get<Payslip>(`/payroll/runs/${runId}/payslips/${id}`)
    return data
  },
  file(runId: string, layoutId?: string): Promise<void> {
    return download(`/payroll/runs/${runId}/file`, { layout_id: layoutId }, 'salaries.csv')
  },
  register(runId: string): Promise<void> {
    return download(`/payroll/runs/${runId}/register`, {}, 'payroll.csv')
  },
  async items(month: string): Promise<{ data: PayItem[]; categories: Record<string, [string, string]> }> {
    const { data } = await http.get<{ data: PayItem[]; categories: Record<string, [string, string]> }>('/payroll/items', {
      params: { month },
    })
    return data
  },
  async saveItem(values: Record<string, unknown>, id?: string): Promise<void> {
    if (id) await http.patch(`/payroll/items/${id}`, values)
    else await http.post('/payroll/items', values)
  },
  async removeItem(id: string): Promise<void> {
    await http.delete(`/payroll/items/${id}`)
  },
  async loans(params: Record<string, unknown> = {}): Promise<Page<Loan>> {
    const { data } = await http.get<Page<Loan>>('/payroll/loans', { params })
    return data
  },
  async createLoan(values: Record<string, unknown>): Promise<Loan> {
    const { data } = await http.post<Loan>('/payroll/loans', values)
    return data
  },
  async decideLoan(id: string, status: 'approved' | 'rejected'): Promise<void> {
    await http.post(`/payroll/loans/${id}/decide`, { status })
  },
  async layouts() {
    const { data } = await http.get<{
      data: {
        id: string
        name: string
        delimiter: string
        with_header: boolean
        bank_only: boolean
        columns: { field: string; header: string }[]
      }[]
      fields: string[]
    }>('/payroll/layouts')
    return data
  },
  async saveLayout(values: Record<string, unknown>, id?: string): Promise<void> {
    if (id) await http.patch(`/payroll/layouts/${id}`, values)
    else await http.post('/payroll/layouts', values)
  },
  async removeLayout(id: string): Promise<void> {
    await http.delete(`/payroll/layouts/${id}`)
  },
  async gosiRates(month: string) {
    const { data } = await http.get<{
      month: string
      schemes: Record<string, { employee: number; employer: number; breakdown: Record<string, number> }>
      wage_min: number
      wage_max: number
    }>('/payroll/gosi-rates', { params: { month } })
    return data
  },
  async provisions() {
    const { data } = await http.get<{
      as_of: string
      data: {
        employee: { id: string; code: string; name_en: string; name_ar: string | null }
        service_years: number
        wage: string
        end_of_service: string
        leave_days: number | null
        leave_pay: string | null
      }[]
      totals: { end_of_service: string; leave_pay: string }
    }>('/payroll/provisions')
    return data
  },
}

export interface PublicJob {
  id: string
  code: string
  title_en: string
  title_ar: string | null
  branch: { name_en: string; name_ar: string | null; city: string | null } | null
  employment_type: string
  saudi_only: boolean
  gender: string | null
  closes_on: string | null
  salary: { min: string | null; max: string | null } | null
  description_en?: string | null
  description_ar?: string | null
  requirements_en?: string | null
  requirements_ar?: string | null
}

export const meApi = {
  async profile() {
    const { data } = await http.get<
      Data<
        Record<string, unknown> & {
          code: string
          name_en: string
          name_ar: string | null
          is_manager: boolean
          documents: EmployeeDocument[]
        }
      >
    >('/me/hr/profile')
    return data.data
  },
  async letters(): Promise<Letter[]> {
    const { data } = await http.get<Data<Letter[]>>('/me/hr/letters')
    return data.data
  },
  async requestLetter(values: Record<string, unknown>): Promise<void> {
    await http.post('/me/hr/letters', values)
  },
  async letter(id: string): Promise<Letter> {
    const { data } = await http.get<Data<Letter>>(`/me/hr/letters/${id}`)
    return data.data
  },
  async today() {
    const { data } = await http.get<{
      punches: { id: string; punched_at: string; source: string; distance: number | null }[]
      day: AttendanceDay | null
      branch: { latitude: string | null; longitude: string | null } | null
    }>('/me/attendance/today')
    return data
  },
  async punch(latitude?: number, longitude?: number): Promise<void> {
    await http.post('/me/attendance/punch', { latitude, longitude })
  },
  async days(month: string): Promise<AttendanceDay[]> {
    const { data } = await http.get<Data<AttendanceDay[]>>('/me/attendance/days', { params: { month } })
    return data.data
  },
  async leave(): Promise<{ balances: LeaveBalances; requests: LeaveRequest[] }> {
    const { data } = await http.get<{ balances: LeaveBalances; requests: LeaveRequest[] }>('/me/leave')
    return data
  },
  async requestLeave(values: Record<string, unknown>): Promise<void> {
    await http.post('/me/leave', formData(values))
  },
  async cancelLeave(id: string): Promise<void> {
    await http.post(`/me/leave/${id}/cancel`)
  },
  async team(): Promise<LeaveRequest[]> {
    const { data } = await http.get<Data<LeaveRequest[]>>('/me/team/leave')
    return data.data
  },
  async payslips() {
    const { data } =
      await http.get<
        Data<{ id: string; month: string; payment_date: string; status: string; gross: string; deductions: string; net: string }[]>
      >('/me/payslips')
    return data.data
  },
  async payslip(id: string): Promise<Payslip> {
    const { data } = await http.get<Payslip>(`/me/payslips/${id}`)
    return data
  },
  async loans(): Promise<Loan[]> {
    const { data } = await http.get<Data<Loan[]>>('/me/loans')
    return data.data
  },
  async requestLoan(values: Record<string, unknown>): Promise<void> {
    await http.post('/me/loans', values)
  },
}

export const lifecycleApi = {
  async checklists(params: Record<string, unknown>): Promise<Checklist[]> {
    const { data } = await http.get<Data<Checklist[]>>('/hr/checklists', { params })
    return data.data
  },
  async employeeChecklists(employeeId: string): Promise<Checklist[]> {
    const { data } = await http.get<Data<Checklist[]>>(`/hr/employees/${employeeId}/checklists`)
    return data.data
  },
  async startChecklist(employeeId: string, kind: string): Promise<void> {
    await http.post(`/hr/employees/${employeeId}/checklists`, { kind })
  },
  async addItem(checklistId: string, values: Record<string, unknown>): Promise<void> {
    await http.post(`/hr/checklists/${checklistId}/items`, values)
  },
  async updateItem(itemId: string, values: Record<string, unknown>): Promise<ChecklistItem> {
    const { data } = await http.patch<ChecklistItem>(`/hr/checklist-items/${itemId}`, values)
    return data
  },
  async deleteItem(itemId: string): Promise<void> {
    await http.delete(`/hr/checklist-items/${itemId}`)
  },
  async templates(): Promise<ChecklistTemplate[]> {
    const { data } = await http.get<Data<ChecklistTemplate[]>>('/hr/checklist-templates')
    return data.data
  },
  async saveTemplate(values: Record<string, unknown>, id?: string): Promise<void> {
    if (id) await http.patch(`/hr/checklist-templates/${id}`, values)
    else await http.post('/hr/checklist-templates', values)
  },
  async clearance(separationId: string): Promise<Clearance> {
    const { data } = await http.get<Data<Clearance>>(`/hr/separations/${separationId}/clearance`)
    return data.data
  },
  async approveSettlement(separationId: string, override: boolean): Promise<void> {
    await http.post(`/hr/separations/${separationId}/approve`, { override_clearance: override })
  },
  async disciplinary(params: Record<string, unknown>): Promise<Page<Disciplinary>> {
    const { data } = await http.get<Page<Disciplinary>>('/hr/disciplinary', { params })
    return data
  },
  async penalty(id: string): Promise<Disciplinary> {
    const { data } = await http.get<Disciplinary>(`/hr/disciplinary/${id}`)
    return data
  },
  async savePenalty(values: Record<string, unknown>, id?: string): Promise<Disciplinary> {
    const { data } = id
      ? await http.patch<Disciplinary>(`/hr/disciplinary/${id}`, values)
      : await http.post<Disciplinary>('/hr/disciplinary', values)
    return data
  },
  async penaltyAction(id: string, action: 'issue' | 'cancel'): Promise<Disciplinary> {
    const { data } = await http.post<Disciplinary>(`/hr/disciplinary/${id}/${action}`)
    return data
  },
  async requests(params: Record<string, unknown>): Promise<Page<HrRequest>> {
    const { data } = await http.get<Page<HrRequest>>('/hr/requests', { params })
    return data
  },
  async decideRequest(id: string, status: string, note?: string): Promise<void> {
    await http.post(`/hr/requests/${id}/decide`, { status, note })
  },
}

export const myLifecycleApi = {
  async resignation(): Promise<{
    data: { id: string; reason: string; source: string; status: string; notice_on: string | null; last_day: string } | null
    notice_days: number | null
    contract_ends_on: string | null
  }> {
    const { data } = await http.get('/me/hr/resignation')
    return data
  },
  async resign(values: Record<string, unknown>): Promise<void> {
    await http.post('/me/hr/resignation', values)
  },
  async tasks(): Promise<{ id: string; kind: string; status: string; done: number; total: number; mine: ChecklistItem[] }[]> {
    const { data } =
      await http.get<Data<{ id: string; kind: string; status: string; done: number; total: number; mine: ChecklistItem[] }[]>>(
        '/me/hr/tasks',
      )
    return data.data
  },
  async completeTask(id: string, done: boolean): Promise<void> {
    await http.patch(`/me/hr/tasks/${id}`, { done })
  },
  async penalties(): Promise<Disciplinary[]> {
    const { data } = await http.get<Data<Disciplinary[]>>('/me/hr/penalties')
    return data.data
  },
  async acknowledgePenalty(id: string, comment: string): Promise<void> {
    await http.post(`/me/hr/penalties/${id}/acknowledge`, { comment })
  },
  async requests(): Promise<HrRequest[]> {
    const { data } = await http.get<Data<HrRequest[]>>('/me/hr/requests')
    return data.data
  },
  async sendRequest(values: Record<string, unknown>): Promise<void> {
    await http.post('/me/hr/requests', values)
  },
  async cancelRequest(id: string): Promise<void> {
    await http.post(`/me/hr/requests/${id}/cancel`)
  },
}

export const exitApi = {
  async get(separationId: string): Promise<{ data: ExitInterview; reasons: string[]; topics: string[] }> {
    const { data } = await http.get<{ data: ExitInterview; reasons: string[]; topics: string[] }>(
      `/hr/separations/${separationId}/exit-interview`,
    )
    return data
  },
  async save(separationId: string, values: Record<string, unknown>): Promise<ExitInterview> {
    const { data } = await http.patch<Data<ExitInterview>>(`/hr/separations/${separationId}/exit-interview`, values)
    return data.data
  },
  async summary(params: Record<string, unknown> = {}) {
    const { data } = await http.get<{
      from: string
      to: string
      count: number
      leavers: number
      reasons: Record<string, number>
      ratings: Record<string, number | null>
      would_rejoin: number | null
      would_recommend: number | null
    }>('/hr/exit-interviews/summary', { params })
    return data
  },
  async mine(): Promise<{ data: ExitInterview | null; reasons: string[]; topics: string[] }> {
    const { data } = await http.get<{ data: ExitInterview | null; reasons: string[]; topics: string[] }>('/me/hr/exit-interview')
    return data
  },
  async saveMine(values: Record<string, unknown>): Promise<ExitInterview> {
    const { data } = await http.patch<Data<ExitInterview>>('/me/hr/exit-interview', values)
    return data.data
  },
}
