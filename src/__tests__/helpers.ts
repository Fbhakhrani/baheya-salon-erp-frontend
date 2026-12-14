import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { i18n, setLocale } from '@/app/i18n'
import type { Locale } from '@/types/api'

/** Runs a composable inside a mounted component, with the app's i18n installed. */
export function withSetup<T>(composable: () => T, locale: Locale = 'en'): T {
  setLocale(locale)
  let result!: T
  mount(
    defineComponent({
      setup() {
        result = composable()
        return () => h('div')
      },
    }),
    { global: { plugins: [i18n] } },
  )
  return result
}
