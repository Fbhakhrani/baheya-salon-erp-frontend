import { describe, expect, it } from 'vitest'
import { unitSwitched, type UnitLine } from '@/modules/purchasing/shared'

const line = (inPacks: boolean, quantity: string, unitCost: string): UnitLine => ({
  product: { purchase_factor: '12' },
  quantity,
  unitCost,
  inPacks,
})
const flip = (l: UnitLine) => {
  l.inPacks = !l.inPacks
  unitSwitched(l)
}

describe('switching a purchase line between packs and pieces', () => {
  it('moves quantity and price together, the total unchanged', () => {
    const l = line(true, '100', '23.60')
    flip(l)
    expect([l.quantity, l.unitCost]).toEqual(['1200', '1.9667'])
  })

  it('comes back to exactly what it was', () => {
    for (const [inPacks, quantity, cost] of [
      [false, '5', '1.9667'],
      [true, '1', '23.60'],
      [true, '100', '11.17'],
    ] as const) {
      const l = line(inPacks, quantity, cost)
      flip(l)
      flip(l)
      expect([l.inPacks, l.quantity, l.unitCost]).toEqual([inPacks, quantity, cost])
    }
  })

  it('converts afresh once something was typed in between', () => {
    const l = line(true, '1', '24')
    flip(l)
    l.quantity = '24'
    flip(l)
    expect([l.quantity, l.unitCost]).toEqual(['2', '24'])
  })
})
