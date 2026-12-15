import { errorMessage as baseErrorMessage, validationErrors as baseValidationErrors } from '@/app/http'
import { i18n } from '@/app/i18n'
import { useI18n } from 'vue-i18n'

/** Shared helpers for the People pages. */
export function usePeople() {
  const { t, locale } = useI18n()

  const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''
  const name = (record: { name_en?: string | null; name_ar?: string | null } | null | undefined) =>
    record ? local(record.name_en, record.name_ar) : ''

  /** The date part of an API date or timestamp: YYYY-MM-DD. */
  const day = (value: string | null | undefined) => (value ? value.slice(0, 10) : '')

  /** A clock time in Riyadh. */
  const time = (value: string | null | undefined) =>
    value
      ? new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Riyadh',
        }).format(new Date(value))
      : '—'

  /** Minutes as "2h 15m". */
  const minutes = (value: number | null | undefined) => {
    const total = Math.round(Number(value ?? 0))
    if (!total) return '—'
    const h = Math.floor(total / 60)
    const m = total % 60
    return h ? (m ? t('hr.hours_minutes', { h, m }) : t('hr.hours_only', { h })) : t('hr.minutes_only', { m })
  }

  const month = (value: string | null | undefined) =>
    value
      ? new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
          calendar: 'gregory',
          month: 'long',
          year: 'numeric',
        }).format(new Date(`${value.slice(0, 7)}-01T12:00:00`))
      : '—'

  const country = (code: string | null | undefined) => {
    if (!code) return '—'
    try {
      return new Intl.DisplayNames([locale.value], { type: 'region' }).of(code.toUpperCase()) ?? code
    } catch {
      return code
    }
  }

  const options = (prefix: string, values: readonly string[]) => values.map((value) => ({ value, label: t(`${prefix}.${value}`) }))

  return { t, locale, local, name, day, time, minutes, month, country, options }
}

export const today = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10)
export const thisMonth = () => today().slice(0, 7)

export const STATUS_TONES: Record<string, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  requested: 'warning',
  enrolled: 'info',
  failed: 'danger',
  probation: 'info',
  active: 'success',
  notice: 'warning',
  left: 'neutral',
  pending: 'warning',
  approved: 'success',
  issued: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
  draft: 'neutral',
  paid: 'success',
  present: 'success',
  absent: 'danger',
  incomplete: 'warning',
  rest: 'neutral',
  holiday: 'info',
  leave: 'info',
  open: 'success',
  on_hold: 'warning',
  closed: 'neutral',
  sent: 'info',
  accepted: 'success',
  declined: 'danger',
  withdrawn: 'neutral',
  scheduled: 'info',
  done: 'success',
  no_show: 'danger',
  acknowledged: 'success',
  submitted: 'warning',
  manager_approved: 'info',
  completed: 'success',
  self_review: 'warning',
  manager_review: 'info',
  available: 'success',
  assigned: 'info',
  maintenance: 'warning',
  retired: 'neutral',
  lost: 'danger',
}

export const DOCUMENT_TYPES = [
  'national_id',
  'iqama',
  'passport',
  'work_permit',
  'visa',
  'medical_insurance',
  'health_certificate',
  'driving_licence',
  'contract',
  'qualification',
  'other',
] as const

export const SEPARATION_REASONS = [
  'resignation',
  'contract_end',
  'termination_notice',
  'termination_unlawful',
  'dismissal_art80',
  'employee_art81',
  'probation',
  'force_majeure',
  'marriage',
  'childbirth',
  'mutual_agreement',
  'retirement',
  'death',
] as const

export const LETTER_TYPES = ['salary_certificate', 'experience', 'introduction', 'no_objection'] as const

export const STAGES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'] as const

/** Common nationalities in Saudi workplaces, Saudi first. */
export const NATIONALITIES = [
  'SA',
  'AE',
  'BH',
  'KW',
  'OM',
  'QA',
  'EG',
  'JO',
  'LB',
  'SY',
  'YE',
  'SD',
  'MA',
  'TN',
  'PK',
  'IN',
  'BD',
  'LK',
  'NP',
  'PH',
  'ID',
  'ET',
  'KE',
  'UG',
  'TR',
  'GB',
  'US',
] as const

/** The API's validation errors as one message per field (empty when it was not a validation error). */
export function validationErrors(error: unknown): Record<string, string> {
  const invalid = baseValidationErrors(error)
  return invalid ? Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? ''])) : {}
}

/** A readable message for any API error. */
export function errorMessage(error: unknown): string {
  return baseErrorMessage(error, i18n.global.t('common.something_wrong'))
}
