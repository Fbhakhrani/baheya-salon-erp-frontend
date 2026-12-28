<script setup lang="ts">
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'

/** Sections of Purchasing. */
const tabs: ModuleTab[] = [
  { name: 'purchasing.orders', label: 'purchasing.tabs.orders' },
  { name: 'purchasing.receive', label: 'purchasing.tabs.receive' },
  { name: 'purchasing.return', label: 'purchasing.tabs.return' },
  { name: 'purchasing.payments', label: 'purchasing.tabs.payments' },
  { name: 'purchasing.requests', label: 'purchasing.tabs.requests' },
  { name: 'purchasing.landed', label: 'purchasing.tabs.landed' },
  { name: 'purchasing.account', label: 'purchasing.tabs.account' },
]
</script>

<template>
  <ModuleTabs :tabs="tabs" label="nav.purchasing" />
</template>
