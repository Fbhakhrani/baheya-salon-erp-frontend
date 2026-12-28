<script setup lang="ts">
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'

/** Sections of Inventory. */
const tabs: ModuleTab[] = [
  { name: 'inventory.products', label: 'inventory.products', permission: 'inventory.view' },
  { name: 'inventory.operations', label: 'inventory.operations', permission: 'inventory.view' },
  { name: 'inventory.expiry', label: 'lots.expiry', permission: 'inventory.view', inner: ['inventory.lots.show'] },
  { name: 'inventory.issues', label: 'issues.tab', permission: 'inventory.view' },
  { name: 'inventory.custody', label: 'custody.tab', permission: 'inventory.view' },
  { name: 'inventory.warehouses', label: 'inventory.warehouses', permission: 'inventory.view' },
  { name: 'inventory.categories', label: 'inventory.categories', permission: 'inventory.view' },
]
</script>

<template>
  <ModuleTabs :tabs="tabs" label="nav.inventory" />
</template>
