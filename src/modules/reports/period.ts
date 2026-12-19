// Report periods: presets such as this month or last quarter, as dates.

export type Preset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'last_quarter'
  | 'this_year'
  | 'last_year'
  | 'custom'
export const presets: Preset[] = [
  'today',
  'yesterday',
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'this_quarter',
  'last_quarter',
  'this_year',
  'last_year',
  'custom',
]
export const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The dates of a preset. Weeks start on Sunday, as the working week does in Saudi Arabia. */
export function presetRange(preset: Preset): [string, string] | null {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const day = (offset: number) => new Date(y, m, d + offset)
  const quarter = Math.floor(m / 3) * 3
  switch (preset) {
    case 'today':
      return [iso(now), iso(now)]
    case 'yesterday':
      return [iso(day(-1)), iso(day(-1))]
    case 'this_week':
      return [iso(day(-now.getDay())), iso(now)]
    case 'last_week':
      return [iso(day(-now.getDay() - 7)), iso(day(-now.getDay() - 1))]
    case 'this_month':
      return [iso(new Date(y, m, 1)), iso(now)]
    case 'last_month':
      return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]
    case 'this_quarter':
      return [iso(new Date(y, quarter, 1)), iso(now)]
    case 'last_quarter':
      return [iso(new Date(y, quarter - 3, 1)), iso(new Date(y, quarter, 0))]
    case 'this_year':
      return [iso(new Date(y, 0, 1)), iso(now)]
    case 'last_year':
      return [iso(new Date(y - 1, 0, 1)), iso(new Date(y - 1, 11, 31))]
    default:
      return null
  }
}
