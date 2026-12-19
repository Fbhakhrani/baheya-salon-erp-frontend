import { describe, expect, it } from 'vitest'
import { beforeVat, halalas, money2, percentOf, sar, share, text, times, total } from '@/app/money'

describe('money', () => {
  it('reads amounts as whole halalas, rounding half away from zero', () => {
    expect(halalas('1234.50')).toBe(123450)
    expect(halalas('12.345')).toBe(1235)
    expect(halalas('12.344')).toBe(1234)
    expect(halalas('-12.345')).toBe(-1235)
    expect(halalas(0.1)).toBe(10)
    expect(halalas(1.005)).toBe(101)
    expect(halalas('.5')).toBe(50)
    expect(halalas('7')).toBe(700)
    expect(halalas('')).toBe(0)
    expect(halalas(null)).toBe(0)
    expect(halalas('abc')).toBe(0)
  })

  it('adds without float errors', () => {
    expect(total([0.1, 0.2])).toBe(30)
    expect(sar(total(['0.10', '0.20']))).toBe(0.3)
    expect(total(['19.99', '0.01', null, ''])).toBe(2000)
  })

  it('writes two decimals', () => {
    expect(text(1250)).toBe('12.50')
    expect(text(5)).toBe('0.05')
    expect(text(-5)).toBe('-0.05')
    expect(text(0)).toBe('0.00')
    expect(money2('7.005')).toBe('7.01')
    expect(money2(2.675)).toBe('2.68')
  })

  it('works out VAT both ways as the server does', () => {
    expect(percentOf(10000, 15)).toBe(1500)
    expect(percentOf(333, 15)).toBe(50) // 49.95 → 50
    expect(percentOf(1000, '2.5')).toBe(25)
    expect(percentOf(-333, 15)).toBe(-50)
    expect(beforeVat(11500, 15)).toBe(10000)
    expect(beforeVat(100, 15)).toBe(87) // 86.96 → 87
    expect(beforeVat(5000, 0)).toBe(5000)
  })

  it('shares and multiplies by quantities', () => {
    expect(share(1000, 1, 3)).toBe(333)
    expect(share(1000, 2, 3)).toBe(667)
    expect(times(1250, '2.5')).toBe(3125)
    expect(times(333, 3)).toBe(999)
    expect(times(1999, '0.333')).toBe(666) // 665.667 → 666
  })
})
