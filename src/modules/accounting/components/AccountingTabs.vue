<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useSession } from '@/modules/auth/session'

/** Sections of Accounting, under the page header. */
const { t } = useI18n()
const route = useRoute()
const session = useSession()

const tabs = [
  { name: 'accounting', label: 'accounting.tabs.overview', match: ['accounting'] },
  {
    name: 'accounting.journals',
    label: 'accounting.tabs.journals',
    match: ['accounting.journals', 'accounting.journal', 'accounting.journal.create'],
  },
  { name: 'accounting.bills', label: 'accounting.tabs.bills', match: ['accounting.bills', 'accounting.bill', 'accounting.bill.create'] },
  { name: 'accounting.transfers', label: 'accounting.tabs.transfers', match: ['accounting.transfers'] },
  { name: 'accounting.bank_statements', label: 'accounting.tabs.bank', match: ['accounting.bank_statements', 'accounting.bank_statement'] },
  { name: 'accounting.branch_settlements', label: 'accounting.tabs.branch_settlements', match: ['accounting.branch_settlements'] },
  { name: 'accounting.suppliers', label: 'accounting.tabs.suppliers', match: ['accounting.suppliers'] },
  { name: 'accounting.accounts', label: 'accounting.tabs.accounts', match: ['accounting.accounts'] },
  { name: 'accounting.cost_centers', label: 'accounting.tabs.cost_centers', match: ['accounting.cost_centers'] },
  { name: 'accounting.currencies', label: 'accounting.tabs.currencies', match: ['accounting.currencies'] },
  { name: 'accounting.reports', label: 'accounting.tabs.reports', match: ['accounting.reports'] },
  { name: 'accounting.settings', label: 'accounting.tabs.settings', match: ['accounting.settings'], permission: 'accounting.close' },
]
const isActive = (match: string[]) => match.includes(String(route.name))
</script>

<template>
  <nav v-tab-bar class="mb-6 tab-bar gap-1 tab-bar-line" :aria-label="t('nav.accounting')">
    <RouterLink
      v-for="tab in tabs.filter((x) => !x.permission || session.can(x.permission))"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="border-b-2 px-4 py-2.5 text-sm whitespace-nowrap"
      :class="isActive(tab.match) ? 'border-primary font-medium text-ink' : 'border-transparent text-muted hover:text-ink'"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
