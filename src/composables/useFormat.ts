import { useI18n } from 'vue-i18n'

/** Locale-aware formatting for dates, Hijri dates, money and phone numbers. */
export function useFormat() {
  const { locale } = useI18n()

  const tag = () => (locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB')

  function date(value: string | null | undefined): string {
    if (!value) return '—'
    return new Intl.DateTimeFormat(tag(), { calendar: 'gregory', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))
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

  /** +966551234567 -> 055 123 4567 for Saudi numbers; other numbers unchanged. */
  function phone(value: string | null | undefined): string {
    if (!value) return '—'
    const match = value.match(/^\+966(5\d)(\d{3})(\d{4})$/)
    return match ? `0${match[1]} ${match[2]} ${match[3]}` : value
  }

  return { date, hijri, money, phone }
}
