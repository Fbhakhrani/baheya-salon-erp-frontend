<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const tabs = [
  { name: 'offers.packages', label: 'offers.packages' },
  { name: 'offers.deals', label: 'offers.deals' },
]
</script>

<template>
  <nav class="mb-5 flex gap-1 overflow-x-auto border-b border-line" :aria-label="t('nav.offers')">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm whitespace-nowrap text-muted hover:text-ink"
      active-class="!border-primary font-medium !text-ink"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
