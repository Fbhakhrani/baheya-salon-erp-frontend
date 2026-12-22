import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { compareValues, sortable, useSort } from '@/composables/useSort'

describe('sorting a list on screen', () => {
  const rows = ref([
    { id: '1', code: 'LV-10', days: '3', employee: { name_en: 'Sara' }, starts_on: '2027-03-05' },
    { id: '2', code: 'LV-9', days: '12', employee: { name_en: 'amal' }, starts_on: null },
    { id: '3', code: 'LV-11', days: '1.5', employee: { name_en: 'Huda' }, starts_on: '2027-01-02' },
  ])

  it('keeps the order until a column is chosen, then sorts up and down', () => {
    const { sort, sorted } = useSort(rows)
    expect(sorted.value.map((r) => r.id)).toEqual(['1', '2', '3'])
    sort.value = 'days'
    expect(sorted.value.map((r) => r.days)).toEqual(['1.5', '3', '12'])
    sort.value = '-days'
    expect(sorted.value.map((r) => r.days)).toEqual(['12', '3', '1.5'])
  })

  it('sorts codes naturally, records by their name, and empty values last', () => {
    const { sort, sorted } = useSort(rows)
    sort.value = 'code'
    expect(sorted.value.map((r) => r.code)).toEqual(['LV-9', 'LV-10', 'LV-11'])
    sort.value = 'employee'
    expect(sorted.value.map((r) => r.employee.name_en)).toEqual(['amal', 'Huda', 'Sara'])
    sort.value = 'starts_on'
    expect(sorted.value.map((r) => r.starts_on)).toEqual(['2027-01-02', '2027-03-05', null])
  })

  it('uses a given reading of a column', () => {
    const { sort, sorted } = useSort(rows, { employee: (r) => -Number(r.days) })
    sort.value = 'employee'
    expect(sorted.value.map((r) => r.employee.name_en)).toEqual(['amal', 'Sara', 'Huda'])
  })

  it('compares the usual kinds of values', () => {
    expect(compareValues('10', '9')).toBeGreaterThan(0)
    expect(compareValues(null, 'a')).toBeGreaterThan(0)
    expect(sortable({ name_en: 'Riyadh', name_ar: 'الرياض' }, 'ar')).toBe('الرياض')
    expect(sortable({ code: 'SUP-1' })).toBe('SUP-1')
  })
})
