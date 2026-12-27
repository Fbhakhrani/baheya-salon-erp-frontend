import type { BranchRef } from '@/modules/branches/types'
import type { StaffRef } from '@/modules/staff/types'

export type AppointmentStatus = 'waiting' | 'booked' | 'confirmed' | 'arrived' | 'in_service' | 'completed' | 'cancelled' | 'no_show'

/** Booked appointments, or walk-ins: each has its own menu, queue and list. */
export type VisitKind = 'booking' | 'walk_in'

export type AppointmentSource = 'front_desk' | 'phone' | 'whatsapp' | 'online' | 'walk_in'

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
  /** The client was compensated for it: a voucher for the same service, or wallet money. */
  compensation?: { code: string; kind: CompensationKind; amount: string; voucher: string | null } | null
}

export type CompensationKind = 'voucher' | 'wallet'

export interface CompensationResult {
  id: string
  code: string
  kind: CompensationKind
  amount: string
  voucher: { id: string; code: string; expires_on: string | null } | null
  commission_removed: string
  /** Services whose commission was already paid, now deducted from a later payroll. */
  deducted_from_payroll: number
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
  staff: (StaffRef & {
    hours: { starts_at: string; ends_at: string } | null
    /** Each span worked that date, a night shift from the evening before included. */
    periods?: { starts_at: string; ends_at: string }[]
    on_leave?: string | null
  })[]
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
  /** full: the service's department has no seat left then (a manager can still book it). */
  slots: { time: string; starts_at: string; staff_ids: string[]; full?: boolean }[]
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

/** A client chosen in the booking form. */
export type PickedClient = NonNullable<Appointment['client']>

/** A client added from the booking form by name and mobile. */
export interface NewClient {
  first_name: string
  last_name: string
  mobile: string
}

/** Seats taken in each department through a day at a branch (bookings only, not walk-ins). */
export interface CapacityBoard {
  date: string
  step: number
  times: string[]
  now_index: number | false
  departments: {
    id: string
    name_en: string
    name_ar: string | null
    seats: number | null
    now: number
    peak: number
    bookings: number
    slots: number[]
  }[]
  overrides: {
    department_id: string
    time: string
    seats: number
    booked: number
    reason: string
    appointment_id: string
    code: string
    user: string | null
  }[]
}
