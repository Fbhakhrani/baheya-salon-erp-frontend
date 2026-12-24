<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { VisitKind } from '@/modules/bookings/types'

/** Sections of Bookings (calendar, queue, all bookings, seats) or of Walk-ins (queue, all walk-ins), under the page header. */
const props = withDefaults(defineProps<{ kind?: VisitKind }>(), { kind: 'booking' })

const { t } = useI18n()

const tabs = computed(() =>
  props.kind === 'walk_in'
    ? [
        { name: 'walk_ins.queue', label: 'walk_ins.queue' },
        { name: 'walk_ins.list', label: 'walk_ins.all' },
      ]
    : [
        { name: 'bookings.calendar', label: 'bookings.calendar' },
        { name: 'bookings.queue', label: 'bookings.queue' },
        { name: 'bookings.list', label: 'bookings.all' },
        { name: 'bookings.capacity', label: 'capacity.board' },
      ],
)
</script>

<template>
  <nav v-tab-bar class="mb-5 tab-bar gap-1 tab-bar-line" :aria-label="t(kind === 'walk_in' ? 'nav.walk_ins' : 'nav.bookings')">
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
