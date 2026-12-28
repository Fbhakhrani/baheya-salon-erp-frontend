<script setup lang="ts">
import { computed } from 'vue'
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'
import type { VisitKind } from '@/modules/bookings/types'

/** Sections of Bookings (calendar, queue, all bookings, seats) or of Walk-ins (queue, all walk-ins). */
const props = withDefaults(defineProps<{ kind?: VisitKind }>(), { kind: 'booking' })

const tabs = computed<ModuleTab[]>(() =>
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
  <ModuleTabs :tabs="tabs" :label="kind === 'walk_in' ? 'nav.walk_ins' : 'nav.bookings'" />
</template>
