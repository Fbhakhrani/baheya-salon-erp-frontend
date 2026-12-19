import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportColumns } from '@/modules/reports/columns'
import { iso, presetRange, presets } from '@/modules/reports/period'

describe('report periods', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Thursday 19 November 2026.
    vi.setSystemTime(new Date(2026, 10, 19, 10, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('writes dates as YYYY-MM-DD', () => {
    expect(iso(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('starts weeks on Sunday', () => {
    expect(presetRange('this_week')).toEqual(['2026-11-15', '2026-11-19'])
    expect(presetRange('last_week')).toEqual(['2026-11-08', '2026-11-14'])
  })

  it('covers whole months, quarters and years', () => {
    expect(presetRange('today')).toEqual(['2026-11-19', '2026-11-19'])
    expect(presetRange('yesterday')).toEqual(['2026-11-18', '2026-11-18'])
    expect(presetRange('this_month')).toEqual(['2026-11-01', '2026-11-19'])
    expect(presetRange('last_month')).toEqual(['2026-10-01', '2026-10-31'])
    expect(presetRange('this_quarter')).toEqual(['2026-10-01', '2026-11-19'])
    expect(presetRange('last_quarter')).toEqual(['2026-07-01', '2026-09-30'])
    expect(presetRange('this_year')).toEqual(['2026-01-01', '2026-11-19'])
    expect(presetRange('last_year')).toEqual(['2025-01-01', '2025-12-31'])
  })

  it('crosses into the previous year for last quarter in January', () => {
    vi.setSystemTime(new Date(2027, 0, 10))
    expect(presetRange('last_quarter')).toEqual(['2026-10-01', '2026-12-31'])
    expect(presetRange('last_month')).toEqual(['2026-12-01', '2026-12-31'])
  })

  it('has no dates for a custom period', () => {
    expect(presets).toContain('custom')
    expect(presetRange('custom')).toBeNull()
  })
})

describe('report columns', () => {
  it('labels the sales report by how it is grouped', () => {
    expect(reportColumns('day').sales[0]).toEqual({ key: 'period', kind: 'text' })
    expect(reportColumns('month').sales[0]).toEqual({ key: 'period', kind: 'text' })
    expect(reportColumns('branch').sales[0]).toEqual({ key: 'branch', kind: 'text' })
    expect(reportColumns('cashier').sales[0]).toEqual({ key: 'cashier', kind: 'text' })
  })

  it('starts every report with a text column, so the totals row has its label', () => {
    for (const cols of Object.values(reportColumns('day'))) expect(cols[0]?.kind).toBe('text')
  })
})
