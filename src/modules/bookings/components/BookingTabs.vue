<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** Sections of Bookings, under the page header. */
const { t } = useI18n()

const tabs = [
  { name: 'bookings.calendar', label: 'bookings.calendar' },
  { name: 'bookings.queue', label: 'bookings.queue' },
  { name: 'bookings.desk', label: 'desk.title' },
  { name: 'bookings.list', label: 'bookings.all' },
]
</script>

<template>
  <nav v-tab-bar class="mb-5 tab-bar gap-1 tab-bar-line" :aria-label="t('nav.bookings')">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="border-b-2 border-transparent px-4 py-2.5 text-sm whitespace-nowrap text-muted hover:text-ink"
      active-class="!border-primary font-medium !text-ink"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
