/**
 * Times on the calendar are shown in the branch's time zone, whatever the browser's.
 * A business day is the calendar day, midnight to midnight; a night shift carries past midnight
 * into the next date.
 */
export const DAY_STARTS_AT = 0

const clockFormats = new Map<string, Intl.DateTimeFormat>()

/** "14:30" in the given time zone. */
export function clock(iso: string | Date, timeZone: string): string {
  let format = clockFormats.get(timeZone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    clockFormats.set(timeZone, format)
  }
  return format.format(typeof iso === 'string' ? new Date(iso) : iso)
}

/** "2026-12-14" in the given time zone. */
export function localDate(moment: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(moment)
}

/** Today's business date at a branch. */
export function businessToday(timeZone: string, now = new Date()): string {
  return localDate(new Date(now.getTime() - DAY_STARTS_AT * 3_600_000), timeZone)
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function minutesBetween(from: string | Date, to: string | Date): number {
  return Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000)
}

/** "Monday 14 December" in the app's language. */
export function dayTitle(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`))
}

/** "۲۳ جمادى الآخرة" style Hijri date, with Latin digits. */
export function hijriTitle(date: string, locale: string): string {
  return new Intl.DateTimeFormat(`${locale === 'ar' ? 'ar' : 'en'}-u-ca-islamic-umalqura-nu-latn`, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`))
}

/** "1 h 30 min" / "45 min". */
export function duration(minutes: number, t: (key: string, values?: Record<string, unknown>) => string): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h && m) return t('bookings.duration_hm', { h, m })
  return h ? t('bookings.duration_h', { h }) : t('bookings.duration_m', { m })
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

/** The Sunday that starts the week of a date (the working week in Saudi Arabia). */
export function weekStart(date: string): string {
  return addDays(date, -weekday(date))
}

/** First and last day of a date's month. */
export function monthBounds(date: string): [string, string] {
  const first = `${date.slice(0, 8)}01`
  const next = new Date(`${first}T12:00:00Z`)
  next.setUTCMonth(next.getUTCMonth() + 1)
  return [first, addDays(next.toISOString().slice(0, 10), -1)]
}

/** The same day a number of months on, kept inside the month ("31 Jan" + 1 → "28 Feb"). */
export function addMonths(date: string, months: number): string {
  const d = new Date(`${date.slice(0, 8)}01T12:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + months)
  const last = monthBounds(d.toISOString().slice(0, 10))[1]
  const day = Math.min(Number(date.slice(8, 10)), Number(last.slice(8, 10)))
  return `${last.slice(0, 8)}${String(day).padStart(2, '0')}`
}

const fmt = (locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { timeZone: 'UTC', ...options })

/** "December 2026". */
export function monthTitle(date: string, locale: string): string {
  return fmt(locale, { month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00Z`))
}

/** "13 – 19 December 2026", or across months "27 Dec – 2 Jan 2027". */
export function rangeTitle(from: string, to: string, locale: string): string {
  return fmt(locale, { day: 'numeric', month: 'long', year: 'numeric' }).formatRange(
    new Date(`${from}T12:00:00Z`),
    new Date(`${to}T12:00:00Z`),
  )
}

/** "Sun", "Mon" … for a date. */
export function weekdayShort(date: string, locale: string): string {
  return fmt(locale, { weekday: 'short' }).format(new Date(`${date}T12:00:00Z`))
}

/** "14 Dec". */
export function shortDate(date: string, locale: string): string {
  return fmt(locale, { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00Z`))
}
