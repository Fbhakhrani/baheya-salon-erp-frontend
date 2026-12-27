import { describe, expect, it } from 'vitest'

import { fromBase, toBase } from '@/modules/accounting/currency'

describe('currency conversion', () => {
  it('starts a line in the document currency from a SAR cost', () => {
    expect(fromBase(44.5, 'USD', '3.75')).toBe('11.87')
    expect(fromBase('44.50', 'SAR', '3.75')).toBe('44.50')
    expect(fromBase(10, 'USD', '')).toBe('10.00')
  })

  it('leaves the price empty when there is no cost', () => {
    expect(fromBase(0, 'USD', '3.75')).toBe('')
    expect(fromBase(null, 'SAR', '1')).toBe('')
  })

  it('converts back to SAR to the halala', () => {
    expect(toBase('11.87', '3.75')).toBe(44.51)
  })

  it('rounds a half halala up, as the books do, though floating point falls just short', () => {
    expect(toBase('135.70', '3.75')).toBe(508.88)
    expect(toBase(-135.7, 3.75)).toBe(-508.88)
    expect(toBase(1.005, 1)).toBe(1.01)
  })
})
