import type { DayKey, StaffShift, WeeklyHours } from '@/types/api'

/** Saturday first, as the business week runs. */
export const DAYS: DayKey[] = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']

/** The business day starts at 06:00; a whole-day shift runs until 06:00 the next morning. */
const DAY_STARTS = '06:00'

/** "10:00 – 22:00", or the whole day. An end before the start is the next morning. */
export function shiftTimes(shift: Pick<StaffShift, 'starts_at' | 'ends_at' | 'all_day'>, t: (key: string) => string): string {
  if (shift.all_day) return t('staff_shifts.all_day')
  const overnight = shift.ends_at <= shift.starts_at
  return `${shift.starts_at} – ${shift.ends_at}${overnight ? ` ${t('staff_shifts.next_day')}` : ''}`
}

/** Minutes worked in one day of the shift. */
export function shiftMinutes(shift: Pick<StaffShift, 'starts_at' | 'ends_at' | 'all_day'>): number {
  if (shift.all_day) return 24 * 60
  const [sh, sm] = shift.starts_at.split(':').map(Number)
  const [eh, em] = shift.ends_at.split(':').map(Number)
  const span = eh! * 60 + em! - (sh! * 60 + sm!)
  return span <= 0 ? span + 24 * 60 : span
}

/** The week a shift gives someone with these days off (as the server works it out). */
export function shiftWeek(shift: Pick<StaffShift, 'starts_at' | 'ends_at' | 'all_day'>, daysOff: DayKey[]): WeeklyHours {
  const day = shift.all_day ? { open: DAY_STARTS, close: DAY_STARTS } : { open: shift.starts_at, close: shift.ends_at }
  return Object.fromEntries(DAYS.map((d) => [d, daysOff.includes(d) ? null : { ...day }]))
}

export const shiftName = (shift: { name_en: string; name_ar: string | null }, locale: string) =>
  (locale === 'ar' && shift.name_ar) || shift.name_en
