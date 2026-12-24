import { http } from '@/app/http'
import type {
  Appointment,
  AppointmentSource,
  AppointmentStatus,
  Availability,
  BookingDays,
  BookingOptions,
  CapacityBoard,
  Branch,
  CalendarDay,
  CalendarRange,
  Client,
  Paginated,
  QueueBoard,
  SupervisorDesk,
  TimeOff,
} from '@/types/api'
import type { CompensationKind, CompensationResult } from './types'

export interface AppointmentLineInput {
  service_id: string
  staff_member_id: string | null
  staff_requested?: boolean
  start?: string | null
  duration_minutes?: number | null
}

export interface AppointmentInput {
  branch_id: string
  client_id?: string | null
  client?: { first_name: string; last_name?: string | null; mobile: string; gender?: 'female' | 'male' | null } | null
  guest_name?: string | null
  walk_in?: boolean
  start_now?: boolean
  status?: 'booked' | 'confirmed'
  source?: Exclude<AppointmentSource, 'walk_in'>
  date?: string
  notes?: string | null
  lines: AppointmentLineInput[]
}

const optionsCache = new Map<string, Promise<BookingOptions>>()

export const bookingsApi = {
  async branches(): Promise<Branch[]> {
    const { data } = await http.get<{ data: Branch[] }>('/branches', { params: { sort: 'created_at' } })
    return data.data.filter((b) => b.is_active)
  },
  async calendar(branchId: string, date: string, cancelled = false): Promise<CalendarDay> {
    const { data } = await http.get<{ data: CalendarDay }>('/bookings/calendar', {
      params: { branch_id: branchId, date, cancelled: cancelled ? 1 : 0 },
    })
    return data.data
  },
  /** Services and staff of a branch for the booking form; kept for the page's lifetime. */
  options(branchId: string, fresh = false): Promise<BookingOptions> {
    if (fresh || !optionsCache.has(branchId)) {
      const request = http
        .get<{ data: BookingOptions }>('/bookings/options', { params: { branch_id: branchId } })
        .then(({ data }) => data.data)
      request.catch(() => optionsCache.delete(branchId))
      optionsCache.set(branchId, request)
    }
    return optionsCache.get(branchId)!
  },
  async capacity(branchId: string, date: string): Promise<CapacityBoard> {
    const { data } = await http.get<{ data: CapacityBoard }>('/bookings/capacity', { params: { branch_id: branchId, date } })
    return data.data
  },
  async availability(params: {
    branch_id: string
    date: string
    service_id: string
    staff_member_id?: string | null
    duration_minutes?: number | null
    except?: string | null
    /** The till's cart: its own held times do not count as taken. */
    cart?: string | null
  }): Promise<Availability> {
    const { data } = await http.get<{ data: Availability }>('/bookings/availability', { params })
    return data.data
  },
  /** Which of the coming days still have free time for the service (with the staff member, if given). */
  async days(params: {
    branch_id: string
    service_id: string
    staff_member_id?: string | null
    from: string
    days?: number
    except?: string | null
    cart?: string | null
  }): Promise<BookingDays> {
    const { data } = await http.get<{ data: BookingDays }>('/bookings/days', { params })
    return data.data
  },
  /** The supervisor's desk: every service of the day, each with its own step. */
  /** Bookings day by day for the week and month calendars. */
  async range(params: {
    branch_id: string
    from: string
    to: string
    staff_member_id?: string | null
    cancelled?: boolean
    per_day?: number
  }): Promise<CalendarRange> {
    const { staff_member_id, cancelled, ...rest } = params
    const { data } = await http.get<{ data: CalendarRange }>('/bookings/range', {
      params: { ...rest, ...(staff_member_id ? { staff_member_id } : {}), ...(cancelled ? { cancelled: 1 } : {}) },
    })
    return data.data
  },
  async desk(branchId: string, date?: string | null): Promise<SupervisorDesk> {
    const { data } = await http.get<{ data: SupervisorDesk }>('/bookings/desk', {
      params: { branch_id: branchId, date: date ?? undefined },
    })
    return data.data
  },
  /** Gives a service to another staff member before it starts (null: anyone, for walk-ins). */
  async changeStaff(id: string, lineId: string, staffId: string | null): Promise<Appointment> {
    const { data } = await http.post<Appointment>(`/appointments/${id}/staff`, { line_id: lineId, staff_member_id: staffId })
    return data
  },
  /** The service is for another client; the invoice stays as issued. */
  async changeClient(id: string, clientId: string): Promise<Appointment> {
    const { data } = await http.post<Appointment>(`/appointments/${id}/client`, { client_id: clientId })
    return data
  },
  async queue(branchId: string): Promise<QueueBoard> {
    const { data } = await http.get<{ data: QueueBoard }>('/bookings/queue', { params: { branch_id: branchId } })
    return data.data
  },
  async get(id: string): Promise<Appointment> {
    const { data } = await http.get<Appointment>(`/appointments/${id}`)
    return data
  },
  async create(input: AppointmentInput): Promise<Appointment> {
    const { data } = await http.post<Appointment>('/appointments', input)
    return data
  },
  async update(id: string, input: AppointmentInput): Promise<Appointment> {
    const { data } = await http.patch<Appointment>(`/appointments/${id}`, input)
    return data
  },
  async setStatus(
    id: string,
    status: AppointmentStatus,
    extra: { reason?: string | null; staff?: (string | null)[] } = {},
  ): Promise<Appointment> {
    const { data } = await http.post<Appointment>(`/appointments/${id}/status`, { status, ...extra })
    return data
  },
  async move(id: string, input: { line_id: string; date: string; start: string; staff_member_id?: string | null }): Promise<Appointment> {
    const { data } = await http.post<Appointment>(`/appointments/${id}/move`, input)
    return data
  },
  /** A walk-in waiting in the queue is booked for a day and time instead (her services one after another). */
  async bookWalkIn(
    id: string,
    input: {
      date: string
      start: string
      source?: Exclude<AppointmentSource, 'walk_in'>
      lines?: { line_id: string; staff_member_id: string | null }[]
    },
  ): Promise<Appointment> {
    const { data } = await http.post<Appointment>(`/appointments/${id}/book`, input)
    return data
  },
  /** The client was not happy: a voucher for the same services, or money in her wallet up to what she paid. */
  async compensate(
    id: string,
    input: { lines: string[]; kind: CompensationKind; amount?: string | null; reason: string },
  ): Promise<CompensationResult> {
    const { data } = await http.post<CompensationResult>(`/appointments/${id}/compensate`, input)
    return data
  },
  /** One booked service goes to another branch, at a day, time and staff member there. */
  async moveToBranch(
    id: string,
    input: { line_id: string; branch_id: string; date: string; start: string; staff_member_id?: string | null },
  ): Promise<Appointment> {
    const { data } = await http.post<Appointment>(`/appointments/${id}/branch`, input)
    return data
  },
  async addTimeOff(input: {
    staff_member_id: string
    branch_id: string
    date: string
    start: string
    end: string
    reason?: string | null
  }): Promise<TimeOff> {
    const { data } = await http.post<{ data: TimeOff }>('/bookings/time-off', input)
    return data.data
  },
  async removeTimeOff(id: string): Promise<void> {
    await http.delete(`/bookings/time-off/${id}`)
  },
  async findClients(term: string): Promise<Client[]> {
    // A term of digits (Latin or Arabic) is a mobile number; anything else is a name.
    const compact = term.replace(/[\s+\-()]/g, '')
    const field = /^[0-9\u0660-\u0669]{3,}$/.test(compact) ? 'mobile' : 'name'
    const { data } = await http.get<Paginated<Client>>('/clients', {
      params: { per_page: 8, q: JSON.stringify({ filters: [], fields: [{ key: field, values: [{ label: term.trim() }] }] }) },
    })
    return data.data
  },
}
