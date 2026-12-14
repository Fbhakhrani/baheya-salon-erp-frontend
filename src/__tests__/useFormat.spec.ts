import { describe, expect, it } from 'vitest'
import { useFormat } from '@/composables/useFormat'
import { withSetup } from './helpers'

describe('useFormat', () => {
  it('formats Saudi mobile numbers the way staff read them', () => {
    const format = withSetup(useFormat)
    expect(format.phone('+966551234567')).toBe('055 123 4567')
    expect(format.phone('+971501234567')).toBe('+971501234567')
    expect(format.phone(null)).toBe('—')
  })

  it('shows money in riyals with Latin digits in both languages', () => {
    expect(withSetup(useFormat, 'en').money(149)).toContain('149')
    expect(withSetup(useFormat, 'ar').money('399.5')).toMatch(/399\.5/)
  })

  it('gives the Hijri date alongside the Gregorian one', () => {
    const format = withSetup(useFormat, 'en')
    expect(format.date('2026-12-13T10:00:00Z')).toBe('13 Dec 2026')
    expect(format.hijri('2026-12-13T10:00:00Z')).toMatch(/1448 AH/)
  })
})
