<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

/** Sections of Purchasing, under the page header. */
const { t } = useI18n()
const route = useRoute()

const tabs = [
  {
    name: 'purchasing.orders',
    label: 'purchasing.tabs.orders',
    match: ['purchasing.orders', 'purchasing.order', 'purchasing.order.create'],
  },
  { name: 'purchasing.receive', label: 'purchasing.tabs.receive', match: ['purchasing.receive'] },
  { name: 'purchasing.return', label: 'purchasing.tabs.return', match: ['purchasing.return'] },
  {
    name: 'purchasing.payments',
    label: 'purchasing.tabs.payments',
    match: ['purchasing.payments', 'purchasing.payment', 'purchasing.payment.create'],
  },
  {
    name: 'purchasing.requests',
    label: 'purchasing.tabs.requests',
    match: ['purchasing.requests', 'purchasing.request', 'purchasing.request.create'],
  },
  {
    name: 'purchasing.landed',
    label: 'purchasing.tabs.landed',
    match: ['purchasing.landed', 'purchasing.landed.show', 'purchasing.landed.create'],
  },
  { name: 'purchasing.account', label: 'purchasing.tabs.account', match: ['purchasing.account'] },
]
const isActive = (match: string[]) => match.includes(String(route.name))
</script>

<template>
  <nav v-tab-bar class="mb-6 tab-bar gap-1 tab-bar-line" :aria-label="t('nav.purchasing')">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="border-b-2 px-4 py-2.5 text-sm whitespace-nowrap"
      :class="isActive(tab.match) ? 'border-primary font-medium text-ink' : 'border-transparent text-muted hover:text-ink'"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
