import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-vue-next'
import { computed, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocalName } from '@/composables/useLocalName'
import { minutesBetween } from '@/modules/bookings/time'
import type { AppointmentStatus, DeskVisit, SupervisorDesk } from '@/types/api'

export type DeskTab = 'to_check_in' | 'in_service' | 'completed' | 'cancelled' | 'all'
/** Which visits: everything, walk-ins only, or booked appointments only. */
export type DeskKind = 'all' | 'walk_in' | 'booking'
export type SortKey = 'default' | 'time' | 'client' | 'service' | 'staff' | 'waiting' | 'status' | 'invoice'

/**
 * The supervisor desk's rows: the visits at one step (tab), found by words (code, queue number,
 * client, mobile, service, beautician, invoice) and sorted by a column or the usual order
 * (waiting walk-ins by queue number, then bookings by time).
 */
export function useDeskRows(
  desk: Ref<SupervisorDesk | null>,
  tab: Ref<DeskTab>,
  query: Ref<string>,
  now: Ref<Date>,
  kind: Ref<DeskKind> = ref('all'),
) {
  const { t, locale } = useI18n()
  const local = useLocalName()

  const sortKey = ref<SortKey>('default')
  const sortDir = ref<'asc' | 'desc'>('asc')

  const clientName = (v: DeskVisit) =>
    v.client ? (locale.value === 'ar' && v.client.full_name_ar) || v.client.full_name : v.guest_name || t('bookings.walk_in_guest')
  const since = (iso: string | null | undefined) => (iso ? Math.max(0, minutesBetween(iso, now.value)) : 0)
  const untilStart = (iso: string) => minutesBetween(now.value, iso)

  const STEPS: Record<DeskTab, AppointmentStatus[]> = {
    to_check_in: ['waiting', 'booked', 'confirmed', 'arrived'],
    in_service: ['in_service'],
    completed: ['completed'],
    cancelled: ['cancelled', 'no_show'],
    all: ['waiting', 'booked', 'confirmed', 'arrived', 'in_service', 'completed', 'cancelled', 'no_show'],
  }

  /** The day's visits of the kind chosen. */
  const ofKind = computed(() =>
    (desk.value?.visits ?? []).filter((v) => kind.value === 'all' || (v.source === 'walk_in') === (kind.value === 'walk_in')),
  )
  /** How many of that kind are at each step, for the tabs. */
  const counts = computed(() => {
    const n = (key: DeskTab) => ofKind.value.filter((v) => STEPS[key].includes(v.status)).length
    return {
      to_check_in: n('to_check_in'),
      in_service: n('in_service'),
      completed: n('completed'),
      cancelled: n('cancelled'),
      all: ofKind.value.length,
    }
  })

  const rows = computed(() => {
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const list = ofKind.value.filter((v) => STEPS[tab.value].includes(v.status))
    const found = list.filter((v) => {
      const text = [
        v.code,
        v.queue_number ? `#${v.queue_number} ${v.queue_number}` : '',
        clientName(v),
        v.client?.mobile ?? '',
        ...v.lines.flatMap((l) => [local(l.service), l.staff ? local(l.staff) : '', l.invoice?.code ?? '']),
      ]
        .join(' ')
        .toLowerCase()
      return words.every((w) => text.includes(w))
    })
    const byDefault = (a: DeskVisit, b: DeskVisit) => {
      // Waiting walk-ins by queue number, then bookings by time.
      if (tab.value === 'to_check_in' && (a.status === 'waiting') !== (b.status === 'waiting')) return a.status === 'waiting' ? -1 : 1
      return (a.queue_number ?? 0) - (b.queue_number ?? 0) || a.starts_at.localeCompare(b.starts_at)
    }
    if (sortKey.value === 'default') return [...found].sort(byDefault)
    const text = (x: string) => x.toLocaleLowerCase(locale.value)
    const value = (v: DeskVisit): string | number => {
      switch (sortKey.value) {
        case 'time':
          return v.starts_at
        case 'client':
          return text(clientName(v))
        case 'service':
          return text(v.lines[0] ? local(v.lines[0].service) : '')
        case 'staff':
          return text(v.lines[0]?.staff ? local(v.lines[0].staff) : '\uffff')
        case 'waiting':
          // Longest wait first: walk-ins since they came, bookings since they were due.
          if (v.status === 'waiting' || v.status === 'arrived') return -since(v.arrived_at ?? v.created_at)
          if (v.status === 'booked' || v.status === 'confirmed') return Math.min(0, untilStart(v.starts_at))
          return 1
        case 'status':
          return STEPS.all.indexOf(v.status)
        case 'invoice':
          return v.lines[0]?.invoice?.code ?? '\uffff'
        default:
          return 0
      }
    }
    const dir = sortDir.value === 'asc' ? 1 : -1
    return [...found].sort((a, b) => {
      const x = value(a)
      const y = value(b)
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), locale.value)
      return c * dir || byDefault(a, b)
    })
  })

  /** Click a column: sort by it; again: the other way; a third time: back to the usual order. */
  function sortBy(key: SortKey): void {
    if (sortKey.value !== key) {
      sortKey.value = key
      sortDir.value = 'asc'
    } else if (sortDir.value === 'asc') sortDir.value = 'desc'
    else sortKey.value = 'default'
  }
  const sortIcon = (key: SortKey) => (sortKey.value !== key ? ArrowUpDown : sortDir.value === 'asc' ? ArrowUp : ArrowDown)
  const ariaSort = (key: SortKey) => (sortKey.value !== key ? 'none' : sortDir.value === 'asc' ? 'ascending' : 'descending')

  return { rows, counts, sortKey, sortDir, sortBy, sortIcon, ariaSort, clientName, since, untilStart }
}
