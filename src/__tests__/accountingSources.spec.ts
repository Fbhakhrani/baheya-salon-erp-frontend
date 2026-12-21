import { describe, expect, it } from 'vitest'
import en from '@/locales/en.json'
import ar from '@/locales/ar.json'
import { sourceRoute } from '@/modules/accounting/shared'

describe('journal sources', () => {
  it('links each kind of source document to its screen', () => {
    expect(sourceRoute('money_transfer', 'x')).toEqual({ name: 'accounting.transfers' })
    expect(sourceRoute('bill', 'b1')).toEqual({ name: 'accounting.bill', params: { id: 'b1' } })
    expect(sourceRoute('stock_document', 's1')).toEqual({ name: 'inventory.operations.show', params: { id: 's1' } })
  })

  it('has no link without a type or an id, or for an unknown type', () => {
    expect(sourceRoute(null, 'x')).toBeNull()
    expect(sourceRoute('bill', null)).toBeNull()
    expect(sourceRoute('something_else', 'x')).toBeNull()
  })

  it('names money transfers in both languages', () => {
    expect(en.accounting.sources.money_transfer).toBe('Money moved')
    expect(ar.accounting.sources.money_transfer).toBeTruthy()
    expect(Object.keys(ar.accounting.transfers).sort()).toEqual(Object.keys(en.accounting.transfers).sort())
  })
})
