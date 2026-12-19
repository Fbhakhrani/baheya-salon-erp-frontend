import { describe, expect, it } from 'vitest'
import { dayKey, daysUntil, initials, segments } from '@/modules/chatter/chatterText'

describe('chatter text', () => {
  it('takes up to two initials from words that start with a letter', () => {
    expect(initials('Sara Al Qahtani')).toBe('SA')
    expect(initials('نورة')).toBe('ن')
    expect(initials('(Accounts) Huda')).toBe('H')
    expect(initials(null)).toBe('')
  })

  it('highlights only the mentions that are still in the text', () => {
    const parts = segments({
      body: 'Please check, @Huda Ali and @Ahmed (Ops).',
      mentions: [
        { id: '1', name: 'Huda Ali' },
        { id: '2', name: 'Ahmed (Ops)' },
        { id: '3', name: 'Removed' },
      ],
    })
    expect(parts).toEqual([
      { text: 'Please check, ', mention: false },
      { text: '@Huda Ali', mention: true },
      { text: ' and ', mention: false },
      { text: '@Ahmed (Ops)', mention: true },
      { text: '.', mention: false },
    ])
  })

  it('leaves a note without mentions whole', () => {
    expect(segments({ body: 'Just a note', mentions: [] })).toEqual([{ text: 'Just a note', mention: false }])
  })

  it('counts days until an activity is due', () => {
    const today = new Date(2026, 11, 19, 15, 30)
    expect(daysUntil('2026-12-19', today)).toBe(0)
    expect(daysUntil('2026-12-20', today)).toBe(1)
    expect(daysUntil('2026-12-16', today)).toBe(-3)
    expect(daysUntil('2027-01-02', today)).toBe(14)
  })

  it('tells days apart regardless of the time', () => {
    expect(dayKey(new Date(2026, 11, 19, 0, 1))).toBe(dayKey(new Date(2026, 11, 19, 23, 59)))
    expect(dayKey(new Date(2026, 11, 19))).not.toBe(dayKey(new Date(2026, 11, 20)))
  })
})
