import { describe, expect, it } from 'vitest'
import ar from '@/locales/ar.json'
import en from '@/locales/en.json'
import { setLocale } from '@/app/i18n'

function keys(tree: object, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null ? keys(value as object, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

describe('translations', () => {
  it('has every English key in Arabic and the other way round', () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort())
  })

  it('switches the page direction with the language', () => {
    setLocale('ar')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ar')
    setLocale('en')
    expect(document.documentElement.dir).toBe('ltr')
  })
})

describe('translation keys used in the code', () => {
  it('all exist in the English file', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')

    const files: string[] = []
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (name === '__tests__' || name === 'locales') continue
        if (statSync(path).isDirectory()) walk(path)
        else if (/\.(ts|vue)$/.test(name)) files.push(path)
      }
    }
    walk(join(process.cwd(), 'src'))

    const known = new Set(keys(en))
    const pattern = /(?:\bt\(\s*|(?:label|title|section): )'([a-z_]+\.[a-z_.]+)'/g
    const missing = files.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(pattern)].map((match) => match[1]).filter((key) => key && !known.has(key)),
    )

    expect(missing).toEqual([])
  })
})
