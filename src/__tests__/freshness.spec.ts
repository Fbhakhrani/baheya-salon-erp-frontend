import { describe, expect, it } from 'vitest'
import { isStaleCode } from '@/app/freshness'

describe('isStaleCode', () => {
  it('knows a code file missing after a new version, in each browser', () => {
    expect(isStaleCode(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Page-1a2b.js'))).toBe(true)
    expect(isStaleCode(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isStaleCode(new TypeError('error loading dynamically imported module'))).toBe(true)
    expect(isStaleCode(new Error('Unable to preload CSS for /assets/Page.css'))).toBe(true)
  })

  it('leaves other errors alone', () => {
    expect(isStaleCode(new Error('Request failed with status code 422'))).toBe(false)
    expect(isStaleCode(null)).toBe(false)
  })
})
