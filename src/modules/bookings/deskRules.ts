import type { AppointmentStatus } from '@/types/api'
import type { DeskLine, DeskVisit } from './types'

/** What the desk's one button does next for a visit. */
export type DeskStep =
  | { kind: 'pay' }
  | { kind: 'check_in'; status: 'in_service'; blocked?: 'choose_staff' }
  | { kind: 'complete'; status: 'completed'; blocked?: 'materials' }

const OPEN: AppointmentStatus[] = ['waiting', 'booked', 'confirmed', 'arrived']

export const isPaid = (v: DeskVisit): boolean => !!v.invoice_id

/** Paid services of a visit still waiting for their materials to be issued. */
export function pendingLines(v: DeskVisit): DeskLine[] {
  return v.lines.filter((l) => l.materials === 'pending' && l.invoice && !l.invoice.refunded)
}

/**
 * The next step of a visit at the desk: pay first (when the salon asks for it), then check in (a
 * walk-in needs a beautician first), then mark done (once the materials are out, when required).
 */
export function nextStepOf(v: DeskVisit, rules: { payFirst: boolean; materialsFirst: boolean }): DeskStep | null {
  if (OPEN.includes(v.status)) {
    if (!isPaid(v) && rules.payFirst) return { kind: 'pay' }
    if (v.status === 'waiting' && !v.lines[0]?.staff) return { kind: 'check_in', status: 'in_service', blocked: 'choose_staff' }
    return { kind: 'check_in', status: 'in_service' }
  }
  if (v.status === 'in_service') {
    if (rules.materialsFirst && pendingLines(v).length) return { kind: 'complete', status: 'completed', blocked: 'materials' }
    return { kind: 'complete', status: 'completed' }
  }
  return null
}

/** What may be done to a visit from its menu, for someone who manages bookings. */
export function deskPermissions(v: DeskVisit, context: { canManage: boolean; branches: number; minutesToStart: number }) {
  const { canManage, branches, minutesToStart } = context
  const unpaidOpen = canManage && !isPaid(v)
  return {
    staff: canManage && OPEN.includes(v.status),
    move: canManage && ['booked', 'confirmed', 'arrived'].includes(v.status),
    moveBranch: canManage && branches > 1 && v.source !== 'walk_in' && ['booked', 'confirmed'].includes(v.status),
    client: canManage && !['completed', 'cancelled', 'no_show'].includes(v.status),
    cancel: unpaidOpen && OPEN.includes(v.status),
    noShow: unpaidOpen && ['booked', 'confirmed'].includes(v.status) && minutesToStart < 0,
  }
}
