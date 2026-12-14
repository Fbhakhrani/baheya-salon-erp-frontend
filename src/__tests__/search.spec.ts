import { describe, expect, it } from 'vitest'
import {
  addFieldValue,
  describePeriods,
  emptyState,
  favoriteName,
  facets,
  groupLabel,
  periodOptions,
  removeFacet,
  toQuery,
  togglePeriod,
  type Translate,
} from '@/components/search/query'
import type { SearchDefinition, SearchState } from '@/components/search/types'

const t: Translate = (key, values) => {
  const words: Record<string, string> = { 'search.or': 'or', 'search.and': 'and', 'search.none': 'None', 'search.ops.<': 'is less than' }
  if (key === 'search.ops_date.<') return 'is before'
  if (key.startsWith('search.intervals.')) return key.split('.').pop() ?? key
  return words[key] ?? (values ? `${key}:${JSON.stringify(values)}` : key)
}

const definition: SearchDefinition = {
  search_fields: [
    { key: 'name', label: { en: 'Name', ar: 'الاسم' }, relation: false },
    { key: 'branch', label: { en: 'Branch', ar: 'الفرع' }, relation: true },
  ],
  filters: [
    [
      { key: 'female', label: { en: 'Female', ar: 'إناث' }, type: 'filter' },
      { key: 'male', label: { en: 'Male', ar: 'ذكور' }, type: 'filter' },
    ],
    [{ key: 'created', label: { en: 'Created on', ar: 'تاريخ الإضافة' }, type: 'date', field: 'created_at' }],
  ],
  group_bys: ['gender', 'created_at:month'],
  fields: [
    { key: 'gender', label: { en: 'Gender', ar: 'الجنس' }, type: 'selection', operators: ['in'], groupable: true },
    { key: 'birth_date', label: { en: 'Date of birth', ar: 'تاريخ الميلاد' }, type: 'date', operators: ['<'], groupable: true },
    { key: 'created_at', label: { en: 'Created on', ar: 'تاريخ الإضافة' }, type: 'datetime', operators: ['<'], groupable: true },
  ],
  timezone: 'Asia/Riyadh',
}

// 13 December 2026, 10:00 in Riyadh
const now = new Date('2026-12-13T07:00:00Z')

describe('search facets', () => {
  it('joins values of one field with "or" and shows one facet per filter section', () => {
    let state: SearchState = emptyState()
    state = addFieldValue(state, 'name', { label: 'sara' })
    state = addFieldValue(state, 'name', { label: 'noura' })
    state = addFieldValue(state, 'name', { label: 'sara' })
    state = { ...state, filters: ['female', 'male'], dates: { created: ['y:2026', 'm:12'] }, groupBy: ['gender', 'created_at:month'] }

    expect(facets(state, definition, 'en', t)).toEqual([
      { id: 'field:name', kind: 'field', title: 'Name', values: ['sara', 'noura'], separator: 'or' },
      { id: 'section:0', kind: 'filter', values: ['Female', 'Male'], separator: 'or' },
      { id: 'section:1', kind: 'filter', values: ['Created on: December 2026'], separator: 'or' },
      { id: 'groupBy', kind: 'groupBy', values: ['Gender', 'Created on: month'], separator: '>' },
    ])
  })

  it('describes custom filters in words, dates as before / after', () => {
    const state: SearchState = {
      ...emptyState(),
      custom: [
        {
          match: 'any',
          rules: [
            { field: 'birth_date', op: '<', value: '2000-01-01' },
            { field: 'gender', op: 'in', value: ['female'] },
          ],
        },
      ],
    }
    expect(facets(state, definition, 'en', t)[0]?.values).toEqual(['Date of birth is before 2000-01-01 or Gender search.ops.in female'])
  })

  it('removes a whole section, including its date filter', () => {
    const state: SearchState = { ...emptyState(), filters: ['female'], dates: { created: ['y:2026'] } }
    expect(removeFacet(state, 'section:1', definition)).toMatchObject({ filters: ['female'], dates: {} })
    expect(removeFacet(state, 'section:0', definition)).toMatchObject({ filters: [], dates: { created: ['y:2026'] } })
  })
})

describe('query sent to the API', () => {
  it('adds what the user selected on top of the active favorite', () => {
    const state: SearchState = {
      ...emptyState(),
      favorite: {
        id: 'f1',
        name_en: 'Ladies',
        name_ar: null,
        query: { filters: ['female'], fields: [{ key: 'name', values: [{ label: 'sara' }] }], group_by: ['gender'] },
      },
      fields: [{ key: 'name', values: [{ label: 'noura' }] }],
      filters: ['female'],
      groupBy: ['created_at:month'],
    }

    expect(toQuery(state)).toEqual({
      fields: [{ key: 'name', values: [{ label: 'sara' }, { label: 'noura' }] }],
      filters: ['female'],
      group_by: ['gender', 'created_at:month'],
    })
  })

  it('is empty when nothing is selected', () => {
    expect(toQuery(emptyState())).toEqual({})
  })
})

describe('date periods', () => {
  it('offers the last three months, the quarters and the last three years', () => {
    expect(periodOptions('Asia/Riyadh', 'en', now).map((o) => o.label)).toEqual([
      'December',
      'November',
      'October',
      'Q4',
      'Q3',
      'Q2',
      'Q1',
      '2026',
      '2025',
      '2024',
    ])
  })

  it('selects the current year with a month and clears months with the last year', () => {
    let selected = togglePeriod([], 'm:12', 'Asia/Riyadh', now)
    expect(selected).toEqual(['m:12', 'y:2026'])
    selected = togglePeriod(selected, 'y:2025', 'Asia/Riyadh', now)
    expect(describePeriods(selected, 'en', t)).toBe('December 2026 or December 2025')
    selected = togglePeriod(selected, 'y:2026', 'Asia/Riyadh', now)
    selected = togglePeriod(selected, 'y:2025', 'Asia/Riyadh', now)
    expect(selected).toEqual([])
  })
})

describe('group labels', () => {
  it('names empty groups "None" and formats date periods', () => {
    expect(groupLabel({ value: null, label: null }, null, 'en', t)).toBe('None')
    expect(groupLabel({ value: 'female', label: { en: 'Female', ar: 'أنثى' } }, null, 'ar', t)).toBe('أنثى')
    expect(groupLabel({ value: '2026-12-01', label: null }, 'month', 'en', t)).toBe('December 2026')
    expect(groupLabel({ value: '2026-10-01', label: null }, 'quarter', 'en', t)).toBe('Q4 2026')
  })
})

describe('favorite names', () => {
  it('uses the name in the screen language, or the other one when missing', () => {
    expect(favoriteName({ name_en: 'Ladies', name_ar: 'السيدات' }, 'ar')).toBe('السيدات')
    expect(favoriteName({ name_en: 'Ladies', name_ar: 'السيدات' }, 'en')).toBe('Ladies')
    expect(favoriteName({ name_en: 'Ladies', name_ar: null }, 'ar')).toBe('Ladies')
    expect(favoriteName({ name_en: null, name_ar: 'السيدات' }, 'en')).toBe('السيدات')
  })
})
