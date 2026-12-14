import type {
  CustomFilter,
  CustomRule,
  Facet,
  FieldDefinition,
  FieldValue,
  Interval,
  Localized,
  SearchDefinition,
  SearchQuery,
  SearchState,
} from './types'

/**
 * The search panel's logic, free of Vue so it can be tested on its own:
 * building the API query, the facets shown in the search box and the date periods.
 */

export type Translate = (key: string, values?: Record<string, unknown>) => string

export function emptyState(): SearchState {
  return { favorite: null, fields: [], filters: [], dates: {}, custom: [], groupBy: [] }
}

export function isEmpty(state: SearchState): boolean {
  return (
    !state.favorite &&
    state.fields.length === 0 &&
    state.filters.length === 0 &&
    Object.keys(state.dates).length === 0 &&
    state.custom.length === 0 &&
    state.groupBy.length === 0
  )
}

/** The query sent to the API: the active favorite plus everything added on top of it. */
export function toQuery(state: SearchState): SearchQuery {
  const base = state.favorite?.query ?? {}
  const fields = [...(base.fields ?? [])].map((facet) => ({ ...facet, values: [...facet.values] }))
  for (const facet of state.fields) {
    const existing = fields.find((f) => f.key === facet.key)
    if (existing) existing.values.push(...facet.values)
    else fields.push({ key: facet.key, values: [...facet.values] })
  }

  const dates: Record<string, string[]> = { ...(base.dates ?? {}) }
  for (const [key, options] of Object.entries(state.dates)) dates[key] = [...new Set([...(dates[key] ?? []), ...options])]

  const query: SearchQuery = {
    fields,
    filters: [...new Set([...(base.filters ?? []), ...state.filters])],
    dates,
    custom: [...(base.custom ?? []), ...state.custom],
    group_by: [...(base.group_by ?? []), ...state.groupBy.filter((g) => !(base.group_by ?? []).includes(g))],
  }

  return compact(query)
}

/** Drops empty parts so URLs and saved favorites stay short. */
export function compact(query: SearchQuery): SearchQuery {
  const result: SearchQuery = {}
  if (query.fields?.length) result.fields = query.fields
  if (query.filters?.length) result.filters = query.filters
  if (query.dates && Object.keys(query.dates).length) result.dates = query.dates
  if (query.custom?.length) result.custom = query.custom
  if (query.group_by?.length) result.group_by = query.group_by
  return result
}

/** A favorite's name in the screen's language, or its other name when that one is missing. */
export function favoriteName(favorite: { name_en: string | null; name_ar: string | null }, locale: string): string {
  return pick({ en: favorite.name_en ?? '', ar: favorite.name_ar ?? '' }, locale)
}

export function pick(label: Localized | null | undefined, locale: string): string {
  if (!label) return ''
  return locale === 'ar' ? label.ar || label.en : label.en || label.ar
}

/* ------------------------------------------------------------------------------------------ */
/* Date periods                                                                               */
/* ------------------------------------------------------------------------------------------ */

export interface PeriodOption {
  id: string
  kind: 'month' | 'quarter' | 'year'
  label: string
}

/** The current date in the business time zone, as year and month (1–12). */
export function today(timezone: string, now = new Date()): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: 'numeric' }).formatToParts(now)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return { year: get('year'), month: get('month') }
}

function monthName(month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  )
}

/** Options of a date filter: the last three months, the four quarters, the last three years. */
export function periodOptions(timezone: string, locale: string, now = new Date()): PeriodOption[] {
  const { year, month } = today(timezone, now)
  const months = [0, 1, 2].map((back) => ((month - 1 - back + 12) % 12) + 1)
  return [
    ...months.map((m) => ({ id: `m:${m}`, kind: 'month' as const, label: monthName(m, locale) })),
    ...[4, 3, 2, 1].map((q) => ({ id: `q:${q}`, kind: 'quarter' as const, label: `Q${q}` })),
    ...[0, 1, 2].map((back) => ({ id: `y:${year - back}`, kind: 'year' as const, label: String(year - back) })),
  ]
}

/**
 * Toggles one option of a date filter the way Odoo does: choosing a month or quarter with no
 * year selects the current year; removing the last year clears the filter.
 */
export function togglePeriod(selected: string[], option: string, timezone: string, now = new Date()): string[] {
  const isYear = option.startsWith('y:')
  if (selected.includes(option)) {
    const remaining = selected.filter((o) => o !== option)
    return isYear && !remaining.some((o) => o.startsWith('y:')) ? [] : remaining
  }
  const next = [...selected, option]
  if (!isYear && !next.some((o) => o.startsWith('y:'))) next.push(`y:${today(timezone, now).year}`)
  return next
}

/** "December 2026 or Q4 2025" */
export function describePeriods(options: string[], locale: string, t: Translate): string {
  const years = options
    .filter((o) => o.startsWith('y:'))
    .map((o) => Number(o.slice(2)))
    .sort((a, b) => b - a)
  const periods = options.filter((o) => !o.startsWith('y:'))
  const label = (period: string) => (period.startsWith('m:') ? monthName(Number(period.slice(2)), locale) : `Q${period.slice(2)}`)
  const parts = periods.length === 0 ? years.map(String) : years.flatMap((year) => periods.map((period) => `${label(period)} ${year}`))
  return parts.join(` ${t('search.or')} `)
}

/* ------------------------------------------------------------------------------------------ */
/* Group-bys                                                                                  */
/* ------------------------------------------------------------------------------------------ */

export const INTERVALS: Interval[] = ['year', 'quarter', 'month', 'week', 'day']

export function parseGroupBy(spec: string): { field: string; interval: Interval | null } {
  const [field = '', interval] = spec.split(':')
  return { field, interval: (interval as Interval | undefined) ?? null }
}

export function isTemporal(field: FieldDefinition | undefined): boolean {
  return field?.type === 'date' || field?.type === 'datetime'
}

/** Label of a group value: the server label, a formatted date period, or "None". */
export function groupLabel(
  group: { value: string | number | boolean | null; label: Localized | null },
  interval: Interval | null,
  locale: string,
  t: Translate,
): string {
  if (group.value === null || group.value === '') return t('search.none')
  if (group.label) return pick(group.label, locale)
  if (interval && typeof group.value === 'string') {
    const [y, m, d] = group.value.split('-').map(Number) as [number, number, number]
    const date = new Date(Date.UTC(y, m - 1, d))
    const tag = locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB'
    const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, { timeZone: 'UTC', ...options }).format(date)
    switch (interval) {
      case 'year':
        return String(y)
      case 'quarter':
        return `Q${Math.floor((m - 1) / 3) + 1} ${y}`
      case 'month':
        return format({ month: 'long', year: 'numeric' })
      case 'week':
        return t('search.week_of', { date: format({ day: 'numeric', month: 'short', year: 'numeric' }) })
      case 'day':
        return format({ day: 'numeric', month: 'short', year: 'numeric' })
    }
  }
  return String(group.value)
}

/* ------------------------------------------------------------------------------------------ */
/* Facets                                                                                     */
/* ------------------------------------------------------------------------------------------ */

/** Operator wording; dates read "is before / is after" instead of "less / greater than". */
export function operatorLabel(op: string, type: string | undefined, t: Translate): string {
  const temporal = type === 'date' || type === 'datetime'
  return temporal && ['>', '>=', '<', '<='].includes(op) ? t(`search.ops_date.${op}`) : t(`search.ops.${op}`)
}

export function describeRule(rule: CustomRule, definition: SearchDefinition, locale: string, t: Translate): string {
  const field = definition.fields.find((f) => f.key === rule.field)
  const name = field ? pick(field.label, locale) : rule.field
  const op = operatorLabel(rule.op, field?.type, t)
  if (['set', 'not_set', 'is_true', 'is_false'].includes(rule.op)) return `${name} ${op}`

  const one = (value: unknown): string => {
    const option = field?.options?.find((o) => o.value === value)
    return option ? pick(option.label, locale) : String(value)
  }
  const value = rule.labels?.length
    ? rule.labels.map((label) => pick(label, locale)).join(', ')
    : Array.isArray(rule.value)
      ? rule.op === 'between'
        ? rule.value.map(one).join(` ${t('search.and')} `)
        : rule.value.map(one).join(', ')
      : one(rule.value)

  return `${name} ${op} ${value}`
}

export function describeCustom(filter: CustomFilter, definition: SearchDefinition, locale: string, t: Translate): string {
  return filter.rules
    .map((rule) => describeRule(rule, definition, locale, t))
    .join(` ${t(filter.match === 'any' ? 'search.or' : 'search.and')} `)
}

export function groupByLabel(spec: string, definition: SearchDefinition, locale: string, t: Translate): string {
  const { field, interval } = parseGroupBy(spec)
  const name = pick(definition.fields.find((f) => f.key === field)?.label, locale) || field
  return interval ? `${name}: ${t(`search.intervals.${interval}`)}` : name
}

/** The chips of the search box, in the order Odoo shows them. */
export function facets(state: SearchState, definition: SearchDefinition, locale: string, t: Translate): Facet[] {
  const result: Facet[] = []

  if (state.favorite) result.push({ id: 'favorite', kind: 'favorite', values: [favoriteName(state.favorite, locale)], separator: 'or' })

  for (const facet of state.fields) {
    const field = definition.search_fields.find((f) => f.key === facet.key)
    result.push({
      id: `field:${facet.key}`,
      kind: 'field',
      title: pick(field?.label, locale) || facet.key,
      values: facet.values.map((v) => (v.names ? pick(v.names, locale) : v.label)),
      separator: 'or',
    })
  }

  definition.filters.forEach((section, index) => {
    const values = section.flatMap((filter) => {
      if (filter.type === 'date') {
        const options = state.dates[filter.key]
        return options?.length ? [`${pick(filter.label, locale)}: ${describePeriods(options, locale, t)}`] : []
      }
      return state.filters.includes(filter.key) ? [pick(filter.label, locale)] : []
    })
    if (values.length) result.push({ id: `section:${index}`, kind: 'filter', values, separator: 'or' })
  })

  state.custom.forEach((filter, index) => {
    result.push({ id: `custom:${index}`, kind: 'custom', values: [describeCustom(filter, definition, locale, t)], separator: 'or' })
  })

  if (state.groupBy.length) {
    result.push({
      id: 'groupBy',
      kind: 'groupBy',
      values: state.groupBy.map((spec) => groupByLabel(spec, definition, locale, t)),
      separator: '>',
    })
  }

  return result
}

/** Removes one facet from the state, as clicking its × does. */
export function removeFacet(state: SearchState, id: string, definition: SearchDefinition): SearchState {
  const next: SearchState = { ...state, dates: { ...state.dates } }
  if (id === 'favorite') next.favorite = null
  else if (id === 'groupBy') next.groupBy = []
  else if (id.startsWith('field:')) next.fields = state.fields.filter((f) => `field:${f.key}` !== id)
  else if (id.startsWith('custom:')) next.custom = state.custom.filter((_, i) => `custom:${i}` !== id)
  else if (id.startsWith('section:')) {
    const section = definition.filters[Number(id.slice(8))] ?? []
    next.filters = state.filters.filter((key) => !section.some((f) => f.key === key))
    for (const filter of section) delete next.dates[filter.key]
  }
  return next
}

/** Adds a value to a field facet, creating the facet when needed ("Name: sara or noura"). */
export function addFieldValue(state: SearchState, key: string, value: FieldValue): SearchState {
  const fields = state.fields.map((f) => ({ ...f, values: [...f.values] }))
  const existing = fields.find((f) => f.key === key)
  const clean: FieldValue = value.id
    ? { label: value.label, id: value.id, ...(value.names ? { names: value.names } : {}) }
    : { label: value.label }
  if (existing) {
    if (!existing.values.some((v) => v.label === clean.label && v.id === clean.id)) existing.values.push(clean)
  } else fields.push({ key, values: [clean] })
  return { ...state, fields }
}
