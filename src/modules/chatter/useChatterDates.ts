import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { dayKey, daysUntil } from './chatterText'

/** How the chatter writes moments: "Today", "Yesterday", times of day, and when an activity is due. */
export function useChatterDates() {
  const { t, locale } = useI18n()
  const format = useFormat()

  function dayLabel(at: string | null): string {
    if (!at) return '—'
    const d = new Date(at)
    const today = new Date()
    const yesterday = new Date()
    yesterday.setDate(today.getDate() - 1)
    if (dayKey(d) === dayKey(today)) return t('chatter.today')
    if (dayKey(d) === dayKey(yesterday)) return t('chatter.yesterday')
    return format.date(at)
  }

  function time(at: string | null): string {
    if (!at) return ''
    return new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: 'numeric', minute: '2-digit' }).format(
      new Date(at),
    )
  }

  function full(at: string | null): string {
    return at ? `${format.date(at)} ${time(at)}` : ''
  }

  /** When an activity is due, with the colour of its urgency. */
  function due(activity: { due_on: string }): { label: string; tone: string; border: string } {
    const days = daysUntil(activity.due_on)
    if (days < 0) return { label: t('chatter.overdue_days', { n: -days }, -days), tone: 'text-danger', border: 'border-s-danger' }
    if (days === 0) return { label: t('chatter.today'), tone: 'text-warning', border: 'border-s-warning' }
    if (days === 1) return { label: t('chatter.tomorrow'), tone: 'text-success', border: 'border-s-success' }
    return { label: t('chatter.due_in', { n: days }, days), tone: 'text-success', border: 'border-s-success' }
  }

  return { dayLabel, time, full, due }
}
