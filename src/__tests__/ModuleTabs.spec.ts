import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n, setLocale } from '@/app/i18n'
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'

const Blank = defineComponent({ render: () => h('div') })
const names = [
  'accounting',
  'accounting.journals',
  'accounting.journal',
  'accounting.journal.create',
  'accounting.reports',
  'inventory.lots.show',
]
const tabs: ModuleTab[] = [
  { name: 'accounting', label: 'accounting.tabs.overview' },
  { name: 'accounting.journals', label: 'accounting.tabs.journals' },
  { name: 'accounting.reports', label: 'accounting.tabs.reports', inner: ['inventory.lots.show'] },
]

async function at(name: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: names.map((n) => ({ path: `/${n}`, name: n, component: Blank })) })
  await router.push({ name })
  await router.isReady()
  return mount(ModuleTabs, { props: { tabs, label: 'nav.accounting' }, global: { plugins: [router, i18n] } })
}

describe('module tabs', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setLocale('en')
  })

  it('shows the sections as tabs on a section page', async () => {
    const tabsBar = await at('accounting.reports')
    expect(tabsBar.find('[data-test="module-tabs"]').exists()).toBe(true)
    expect(tabsBar.findAll('a')).toHaveLength(3)
    expect(tabsBar.find('[data-active="true"]').text()).toBe('Financial reports')
  })

  it('shows only the way back on a page inside a section', async () => {
    for (const name of ['accounting.journal', 'accounting.journal.create']) {
      const back = await at(name)
      expect(back.find('[data-test="module-tabs"]').exists()).toBe(false)
      // The most specific section, not the module overview whose name every page starts with.
      expect(back.find('[data-test="module-back"] a').text()).toBe('Back to Journal entries')
    }
    expect((await at('inventory.lots.show')).find('[data-test="module-back"] a').text()).toBe('Back to Financial reports')
  })
})
