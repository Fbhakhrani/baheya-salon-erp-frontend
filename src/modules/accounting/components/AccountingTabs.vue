<script setup lang="ts">
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'

/** Sections of Accounting. */
const tabs: ModuleTab[] = [
  { name: 'accounting', label: 'accounting.tabs.overview' },
  { name: 'accounting.journals', label: 'accounting.tabs.journals' },
  { name: 'accounting.bills', label: 'accounting.tabs.bills' },
  { name: 'accounting.transfers', label: 'accounting.tabs.transfers' },
  { name: 'accounting.bank_statements', label: 'accounting.tabs.bank' },
  { name: 'accounting.branch_settlements', label: 'accounting.tabs.branch_settlements' },
  { name: 'accounting.suppliers', label: 'accounting.tabs.suppliers' },
  { name: 'accounting.assets', label: 'accounting.tabs.assets' },
  { name: 'accounting.accounts', label: 'accounting.tabs.accounts' },
  { name: 'accounting.cost_centers', label: 'accounting.tabs.cost_centers' },
  { name: 'accounting.currencies', label: 'accounting.tabs.currencies' },
  { name: 'accounting.reports', label: 'accounting.tabs.reports' },
  { name: 'accounting.settings', label: 'accounting.tabs.settings', permission: 'accounting.close' },
]
</script>

<template>
  <ModuleTabs :tabs="tabs" label="nav.accounting" />
</template>
