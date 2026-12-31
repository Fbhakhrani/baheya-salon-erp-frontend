import { describe, expect, it } from 'vitest'
import { brandOf } from '@/app/brands'

describe('brandOf', () => {
  it('builds Baheya when no brand or an unknown one is set', () => {
    expect(brandOf().key).toBe('baheya')
    expect(brandOf('unknown').assets.appIcon).toBe('/brand/baheya-app-icon.svg')
  })

  it('gives each brand its own names and logos', () => {
    const macros = brandOf('macros')
    expect([macros.nameEn, macros.nameAr]).toEqual(['Macros', 'ماكروس'])
    expect(macros.assets.logoOnDark).toBe('/brand/macros-logo-white.png')
  })

  it('lets the names be overridden, keeping the logos', () => {
    const named = brandOf('macros', { en: 'Macros Spa' })
    expect([named.nameEn, named.nameAr, named.assets.wordmark]).toEqual(['Macros Spa', 'ماكروس', '/brand/macros-wordmark.png'])
  })
})
