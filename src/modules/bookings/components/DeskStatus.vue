<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import { clock, duration } from '@/modules/bookings/time'
import { statusTone } from '@/modules/bookings/status'
import type { DeskVisit } from '../types'

/** Where a visit stands: its status, how long it has waited, when it started, ended or why it was cancelled. */
defineProps<{ visit: DeskVisit; timezone: string; since: (at: string | null | undefined) => number }>()

const { t } = useI18n()
</script>

<template>
  <div>
    <AppBadge :tone="statusTone[visit.status]">{{ t(`bookings.statuses.${visit.status}`) }}</AppBadge>
    <span class="mt-1 block text-xs text-muted" dir="auto">
      <template v-if="visit.status === 'waiting'">{{
        t('bookings.board.waiting_for', { time: duration(since(visit.arrived_at ?? visit.created_at), t) })
      }}</template>
      <template v-else-if="visit.status === 'in_service'"
        >{{ t('desk.started', { time: visit.started_at ? clock(visit.started_at, timezone) : '' }) }} ·
        {{ t('bookings.board.ends_at', { time: clock(visit.ends_at, timezone) }) }}</template
      >
      <template v-else-if="visit.status === 'completed' && visit.completed_at">{{
        t('desk.finished', { time: clock(visit.completed_at, timezone) })
      }}</template>
      <template v-else-if="visit.cancel_reason">{{ visit.cancel_reason }}</template>
    </span>
  </div>
</template>
