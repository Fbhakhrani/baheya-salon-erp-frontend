<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppCard from '@/components/ui/AppCard.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import { useFormat } from '@/composables/useFormat'
import { attendanceApi } from '../api'
import type { AttendanceDay } from '../types'
import { today, usePeople } from '../util'
import DataTable from './DataTable.vue'
import StatusBadge from './StatusBadge.vue'

/** An employee's last 30 days of attendance: in and out, late and overtime. */
const props = defineProps<{ employeeId: string }>()

const { t, time, minutes } = usePeople()
const format = useFormat()
const days = ref<AttendanceDay[]>([])

onMounted(async () => {
  const to = today()
  const from = new Date(Date.parse(to) - 30 * 86400000).toISOString().slice(0, 10)
  days.value = (await attendanceApi.days({ employee_id: props.employeeId, from, to })).reverse()
})

const dayColumns = computed<Column[]>(() => [
  { key: 'date', label: t('hr.date') },
  { key: 'status', label: t('common.status') },
  { key: 'first_in', label: t('hr.in_out') },
  { key: 'late_minutes', label: t('hr.late'), class: 'hidden sm:table-cell' },
  { key: 'overtime_minutes', label: t('hr.overtime'), class: 'hidden sm:table-cell' },
])
</script>

<template>
  <AppCard :title="t('hr.last_30_days')" :padded="false">
    <DataTable :rows="days" :columns="dayColumns" :empty-text="t('hr.no_attendance')">
      <template #cell-date="{ row }">{{ format.date(row.date) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" prefix="hr.day_status" /></template>
      <template #cell-first_in="{ row }"
        ><span dir="ltr" class="tabular-nums">{{ time(row.first_in) }} – {{ time(row.last_out) }}</span></template
      >
      <template #cell-late_minutes="{ row }">{{ minutes(row.late_minutes) }}</template>
      <template #cell-overtime_minutes="{ row }">{{ minutes(row.overtime_minutes) }}</template>
    </DataTable>
  </AppCard>
</template>
