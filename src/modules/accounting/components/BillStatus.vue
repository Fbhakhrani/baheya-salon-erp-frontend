<script setup lang="ts">
import { today } from '@/modules/accounting/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Bill } from '../api'

/** Draft, unpaid, partly paid, paid, overdue or cancelled — as a coloured badge. */
const props = defineProps<{ bill: Bill }>()
const { t } = useI18n()

const status = computed(() => {
  const b = props.bill
  if (b.status !== 'posted') return b.status
  const paid = Number(b.paid)
  const total = Number(b.total)
  if (paid >= total) return 'paid'
  if (b.due_date && b.due_date < today()) return 'overdue'
  return paid > 0 ? 'partly_paid' : 'unpaid'
})
const tone: Record<string, string> = {
  draft: 'bg-surface-muted text-ink-soft',
  unpaid: 'bg-info-soft text-info',
  partly_paid: 'bg-warning-soft text-warning',
  overdue: 'bg-danger-soft text-danger',
  paid: 'bg-success-soft text-success',
  cancelled: 'bg-surface-muted text-muted line-through',
}
</script>

<template>
  <span class="rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap" :class="tone[status]">{{
    t(`accounting.bills.status.${status}`)
  }}</span>
</template>
