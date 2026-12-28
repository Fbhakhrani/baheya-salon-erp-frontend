<script setup lang="ts">
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'

/** Sections of Packages & deals. */
const tabs: ModuleTab[] = [
  { name: 'offers.packages', label: 'offers.packages' },
  { name: 'offers.deals', label: 'offers.deals' },
  { name: 'offers.vouchers', label: 'offers.vouchers' },
]
</script>

<template>
  <ModuleTabs :tabs="tabs" label="nav.offers" />
</template>
