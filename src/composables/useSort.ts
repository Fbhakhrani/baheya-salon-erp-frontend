import { computed, ref, type Ref } from 'vue'

type Value = string | number | boolean | null | undefined

/** What a cell holds, as something to sort by: a record by its name (or code), anything else as is. */
export function sortable(value: unknown, locale = 'en'): Value {
  if (value === null || value === undefined) return null
  if (typeof value !== 'object') return value as Value
  const r = value as Record<string, unknown>
  const name = (locale === 'ar' && (r.name_ar || r.full_name_ar)) || r.name_en || r.full_name || r.name || r.label || r.code
  return typeof name === 'string' || typeof name === 'number' ? name : null
}

/** Compares two cell values: numbers (and numeric strings) as numbers, text naturally, empty last. */
export function compareValues(a: Value, b: Value, locale = 'en'): number {
  const empty = (v: Value) => v === null || v === undefined || v === ''
  if (empty(a) || empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1
  const na = typeof a === 'number' ? a : typeof a === 'string' && /^-?\d+(\.\d+)?$/.test(a.trim()) ? Number(a) : NaN
  const nb = typeof b === 'number' ? b : typeof b === 'string' && /^-?\d+(\.\d+)?$/.test(b.trim()) ? Number(b) : NaN
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb
  return String(a).localeCompare(String(b), locale, { numeric: true, sensitivity: 'base' })
}

/**
 * Sorting for a list shown all on one page: `sort` is `key` or `-key`; each key reads its value
 * from a row (by default the row's field of that name). Rows keep their order until sorted.
 */
export function useSort<T>(rows: Ref<T[]>, values: Record<string, (row: T) => Value> = {}, initial = '', locale?: Ref<string>) {
  const sort = ref(initial)
  const sorted = computed(() => {
    const key = sort.value.replace(/^-/, '')
    if (!key) return rows.value
    const read = values[key] ?? ((row: T) => sortable((row as Record<string, unknown>)[key], locale?.value))
    const direction = sort.value.startsWith('-') ? -1 : 1
    return [...rows.value].sort((a, b) => direction * compareValues(read(a), read(b), locale?.value))
  })
  return { sort, sorted }
}
