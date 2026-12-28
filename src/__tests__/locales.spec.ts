import { describe, expect, it } from 'vitest'
import ar from '@/locales/ar.json'
import en from '@/locales/en.json'

/** Every key path in a translation file, e.g. "inventory.move_kinds.sale". */
function keys(tree: object, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))
}

describe('translations', () => {
  it('has the same keys in English and Arabic', () => {
    const english = new Set(keys(en))
    const arabic = new Set(keys(ar))
    expect([...english].filter((k) => !arabic.has(k))).toEqual([])
    expect([...arabic].filter((k) => !english.has(k))).toEqual([])
  })

  it('names every kind of stock movement', () => {
    for (const kind of ['receipt', 'adjustment', 'transfer_in', 'transfer_out', 'consumption', 'sale', 'supplier_return', 'revaluation']) {
      expect(en.inventory.move_kinds).toHaveProperty(kind)
      expect(ar.inventory.move_kinds).toHaveProperty(kind)
    }
  })
})
