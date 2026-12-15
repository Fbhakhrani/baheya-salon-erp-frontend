<script setup lang="ts">
import { useFormat } from '@/composables/useFormat'
import type { HrRequest } from '../types'
import { usePeople } from '../util'

/** One line describing what a request asks for. */
defineProps<{ request: HrRequest }>()
const { t } = usePeople()
const format = useFormat()
const str = (v: unknown) => (typeof v === 'string' ? v : '')
</script>

<template>
  <span class="text-xs text-ink-soft">
    <template v-if="request.type === 'exit_reentry'">
      {{ t(`hr.requests.visa.${str(request.details.visa)}`) }} · {{ format.date(str(request.details.leaves_on)) }} →
      {{ format.date(str(request.details.returns_on)) }}
      <template v-if="request.details.destination"> · {{ str(request.details.destination) }}</template>
    </template>
    <template v-else-if="request.type === 'final_exit'">{{
      t('hr.requests.leaves_on', { date: format.date(str(request.details.leaves_on)) })
    }}</template>
    <template v-else-if="request.type === 'iqama_renewal'">{{ t('hr.requests.months', { n: request.details.months }) }}</template>
    <template v-else-if="request.type === 'profile_update'">
      <span v-for="(value, field) in request.details.changes" :key="field" class="block">
        {{ t(`hr.requests.fields.${field}`) }}: <span class="text-muted line-through">{{ request.details.before?.[field] || '—' }}</span> →
        <strong dir="auto">{{ value }}</strong>
      </span>
    </template>
    <template v-else>{{ str(request.details.subject) }}</template>
    <span v-if="request.note" class="block text-muted">{{ request.note }}</span>
  </span>
</template>
