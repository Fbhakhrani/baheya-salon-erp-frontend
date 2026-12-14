<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useSession } from '@/modules/auth/session'

/** Sections of Inventory, under the page header. */
const { t } = useI18n()
const session = useSession()

const tabs = [
  { name: 'inventory.products', label: 'inventory.products' },
  { name: 'inventory.operations', label: 'inventory.operations' },
  { name: 'inventory.warehouses', label: 'inventory.warehouses' },
  { name: 'inventory.categories', label: 'inventory.categories' },
]
</script>

<template>
  <nav class="mb-6 flex gap-1 overflow-x-auto border-b border-line" :aria-label="t('nav.inventory')">
    <RouterLink
      v-for="tab in tabs.filter(() => session.can('inventory.view'))"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm whitespace-nowrap text-muted hover:text-ink"
      active-class="!border-primary font-medium !text-ink"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
