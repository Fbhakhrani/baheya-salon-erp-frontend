import { describe, expect, it } from 'vitest'
import { deskPermissions, nextStepOf, pendingLines } from '@/modules/bookings/deskRules'
import type { DeskVisit } from '@/modules/bookings/types'

const visit = (over: Omit<Partial<DeskVisit>, 'lines'> & { lines?: object[] } = {}): DeskVisit =>
  ({
    id: 'v1',
    status: 'booked',
    source: 'front_desk',
    invoice_id: null,
    ...over,
    lines: (over.lines ?? [{ staff: { id: 's1' }, materials: 'none', invoice: null }]) as DeskVisit['lines'],
  }) as DeskVisit

const rules = { payFirst: true, materialsFirst: true }

describe('the desk next step', () => {
  it('asks for payment first when the salon wants it', () => {
    expect(nextStepOf(visit(), rules)).toEqual({ kind: 'pay' })
    expect(nextStepOf(visit(), { ...rules, payFirst: false })).toEqual({ kind: 'check_in', status: 'in_service' })
  })

  it('needs a beautician before a walk-in is checked in', () => {
    const walkIn = visit({ status: 'waiting', invoice_id: 'i1', lines: [{ staff: null, materials: 'none', invoice: null }] })
    expect(nextStepOf(walkIn, rules)).toEqual({ kind: 'check_in', status: 'in_service', blocked: 'choose_staff' })
  })

  it('holds a service in progress until its materials are out', () => {
    const pending = visit({
      status: 'in_service',
      invoice_id: 'i1',
      lines: [{ staff: { id: 's1' }, materials: 'pending', invoice: { id: 'i1', refunded: false } }] as never,
    })
    expect(pendingLines(pending)).toHaveLength(1)
    expect(nextStepOf(pending, rules)).toEqual({ kind: 'complete', status: 'completed', blocked: 'materials' })
    expect(nextStepOf(pending, { ...rules, materialsFirst: false })).toEqual({ kind: 'complete', status: 'completed' })
  })

  it('does not wait for the materials of a refunded service', () => {
    const refunded = visit({
      status: 'in_service',
      invoice_id: 'i1',
      lines: [{ staff: { id: 's1' }, materials: 'pending', invoice: { id: 'i1', refunded: true } }] as never,
    })
    expect(nextStepOf(refunded, rules)).toEqual({ kind: 'complete', status: 'completed' })
  })

  it('has nothing left to do once a visit is over', () => {
    for (const status of ['completed', 'cancelled', 'no_show'] as const) expect(nextStepOf(visit({ status }), rules)).toBeNull()
  })
})

describe('what the desk may do to a visit', () => {
  const ctx = { canManage: true, branches: 2, minutesToStart: 30 }

  it('lets nothing be changed without the right to manage bookings', () => {
    expect(Object.values(deskPermissions(visit(), { ...ctx, canManage: false })).some(Boolean)).toBe(false)
  })

  it('marks a no-show only once the time has passed, and never a paid visit', () => {
    expect(deskPermissions(visit(), ctx).noShow).toBe(false)
    expect(deskPermissions(visit(), { ...ctx, minutesToStart: -5 }).noShow).toBe(true)
    expect(deskPermissions(visit({ invoice_id: 'i1' }), { ...ctx, minutesToStart: -5 }).noShow).toBe(false)
  })

  it('cancels only unpaid visits that have not finished', () => {
    expect(deskPermissions(visit(), ctx).cancel).toBe(true)
    expect(deskPermissions(visit({ invoice_id: 'i1' }), ctx).cancel).toBe(false)
    expect(deskPermissions(visit({ status: 'in_service' }), ctx).cancel).toBe(false)
  })

  it('moves to another branch only booked visits, not walk-ins, and only with two branches', () => {
    expect(deskPermissions(visit(), ctx).moveBranch).toBe(true)
    expect(deskPermissions(visit(), { ...ctx, branches: 1 }).moveBranch).toBe(false)
    expect(deskPermissions(visit({ source: 'walk_in' }), ctx).moveBranch).toBe(false)
    expect(deskPermissions(visit({ status: 'arrived' }), ctx).moveBranch).toBe(false)
  })
})
