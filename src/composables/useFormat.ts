import { useI18n } from 'vue-i18n'

/** Locale-aware formatting for dates, Hijri dates, money and phone numbers. */
export function useFormat() {
  const { locale } = useI18n()

  const tag = () => (locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB')

  function date(value: string | null | undefined): string {
    if (!value) return '—'
    // en-GB writes September as "Sept"; keep every month to three letters.
    return new Intl.DateTimeFormat(tag(), { calendar: 'gregory', day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(value))
      .replace('Sept', 'Sep')
  }

  /** A payroll month (any date in it): December 2026. */
  function month(value: string | null | undefined): string {
    if (!value) return ''
    return new Intl.DateTimeFormat(tag(), { calendar: 'gregory', month: 'long', year: 'numeric' }).format(
      new Date(`${value.slice(0, 10)}T00:00:00`),
    )
  }

  /** A date with its time in Riyadh: 24 Dec 2026, 13:27. */
  function dateTime(value: string | null | undefined): string {
    if (!value) return '—'
    return new Intl.DateTimeFormat(tag(), {
      calendar: 'gregory',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Riyadh',
    })
      .format(new Date(value))
      .replace('Sept', 'Sep')
  }

  function hijri(value: string | null | undefined): string {
    if (!value) return '—'
    return new Intl.DateTimeFormat(`${locale.value === 'ar' ? 'ar' : 'en'}-u-ca-islamic-umalqura-nu-latn`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(value))
  }

  function money(value: number | string, currency = 'SAR'): string {
    return new Intl.NumberFormat(tag(), { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value))
  }

  /** Whole numbers with thousands separators: 124609 -> 124,609. */
  function number(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') return '—'
    return Number(value).toLocaleString('en', { maximumFractionDigits: 2 })
  }

  /** +966551234567 -> 055 123 4567 for Saudi numbers; other numbers unchanged. */
  function phone(value: string | null | undefined): string {
    if (!value) return '—'
    const match = value.match(/^\+966(5\d)(\d{3})(\d{4})$/)
    return match ? `0${match[1]} ${match[2]} ${match[3]}` : value
  }

  /** "5 minutes ago", "yesterday". */
  function relative(value: string | null | undefined): string {
    if (!value) return ''
    const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60_000)
    const rtf = new Intl.RelativeTimeFormat(tag(), { numeric: 'auto' })
    if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute')
    if (Math.abs(minutes) < 60 * 24) return rtf.format(Math.round(minutes / 60), 'hour')
    return rtf.format(Math.round(minutes / 1440), 'day')
  }

  return { date, dateTime, hijri, money, month, number, phone, relative }
}
