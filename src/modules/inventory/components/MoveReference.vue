<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import type { MoveSource } from '@/types/api'

/** A stock move named for what it was, with its reference opening the record it came from. */
const props = defineProps<{ move: MoveSource }>()
const { t } = useI18n()

const to = computed<RouteLocationRaw | null>(() => {
  const m = props.move
  if (m.document_id) return { name: 'inventory.operations.show', params: { id: m.document_id } }
  if (m.invoice_id) return { name: 'invoice', params: { id: m.invoice_id } }
  if (m.issue_id) return { name: 'inventory.issues.show', params: { id: m.issue_id } }
  return null
})
</script>

<template>
  <span>
    {{ t(`lots.events.${move.event}`) }}
    <RouterLink v-if="move.reference && to" :to="to" class="ms-1 font-mono text-xs text-primary hover:underline">{{
      move.reference
    }}</RouterLink>
    <span v-else-if="move.reference" class="ms-1 font-mono text-xs text-muted">{{ move.reference }}</span>
  </span>
</template>
