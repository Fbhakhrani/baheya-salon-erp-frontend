<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { leaveApi } from '../api'
import type { LeaveBalances, LeaveRequest } from '../types'
import { errorMessage, today, usePeople } from '../util'
import DataTable from './DataTable.vue'
import LeaveDialog from './LeaveDialog.vue'
import StatusBadge from './StatusBadge.vue'

/** An employee's annual leave balance and leave history: recording leave and adjusting the balance. */
const props = defineProps<{ employeeId: string }>()

const { t, name } = usePeople()
const session = useSession()
const format = useFormat()
const toast = useToast()

const balances = ref<LeaveBalances | null>(null)
const requests = ref<LeaveRequest[]>([])
const leaveOpen = ref(false)
const adjustOpen = ref(false)
const busy = ref(false)
const adjust = reactive({ days: 0, reason: '', effective_on: today() })

async function load(): Promise<void> {
  ;[balances.value, requests.value] = await Promise.all([
    leaveApi.balances(props.employeeId),
    leaveApi.requests({ employee_id: props.employeeId, per_page: 50 }).then((p) => p.data),
  ])
}
onMounted(load)

const requestColumns = computed<Column[]>(() => [
  { key: 'leave_type', label: t('hr.leave_type') },
  { key: 'starts_on', label: t('hr.dates') },
  { key: 'days', label: t('hr.days'), align: 'end' },
  { key: 'status', label: t('common.status') },
])
async function saveAdjustment(): Promise<void> {
  busy.value = true
  try {
    const annual = balances.value?.types.find((x) => x.key === 'annual')
    await leaveApi.adjust(props.employeeId, { ...adjust, leave_type_id: annual?.id })
    adjustOpen.value = false
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <div class="grid gap-5 lg:grid-cols-3">
      <AppCard :title="t('hr.annual_leave')">
        <template #actions>
          <AppButton v-if="session.can('leave.manage')" size="sm" @click="adjustOpen = true">{{ t('hr.adjust') }}</AppButton>
        </template>
        <div v-if="balances" class="text-sm">
          <p class="text-3xl font-semibold tabular-nums">{{ balances.annual.balance.toFixed(1) }}</p>
          <p class="text-muted">{{ t('hr.days_available', { booked: balances.annual.booked }) }}</p>
          <dl class="mt-4 space-y-2">
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('hr.entitlement') }}</dt>
              <dd>{{ t('hr.days_per_year', { n: balances.annual.entitlement }) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('hr.earned') }}</dt>
              <dd class="tabular-nums">{{ balances.annual.earned.toFixed(2) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('hr.taken') }}</dt>
              <dd class="tabular-nums">{{ balances.annual.taken.toFixed(2) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('hr.adjusted') }}</dt>
              <dd class="tabular-nums">{{ balances.annual.adjusted.toFixed(2) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-muted">{{ t('hr.sick_last_year') }}</dt>
              <dd class="tabular-nums">{{ balances.sick_last_year }}</dd>
            </div>
          </dl>
        </div>
      </AppCard>
      <AppCard class="lg:col-span-2" :title="t('hr.leave_history')" :padded="false">
        <template #actions>
          <AppButton v-if="session.can('leave.manage')" size="sm" :icon="Plus" @click="leaveOpen = true">{{
            t('hr.record_leave')
          }}</AppButton>
        </template>
        <DataTable :rows="requests" :columns="requestColumns" :empty-text="t('hr.no_leave')">
          <template #cell-leave_type="{ row }">{{ name(row.leave_type) }}</template>
          <template #cell-starts_on="{ row }">{{ format.date(row.starts_on) }} → {{ format.date(row.ends_on) }}</template>
          <template #cell-days="{ row }"
            ><span class="tabular-nums">{{ Number(row.days) }}</span></template
          >
          <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
        </DataTable>
      </AppCard>
    </div>

    <LeaveDialog v-model:open="leaveOpen" :employee-id="employeeId" @saved="load" />

    <AppDialog v-model:open="adjustOpen" :title="t('hr.adjust_balance')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model.number="adjust.days" type="number" step="0.5" :label="t('hr.days')" :hint="t('hr.adjust_hint')" />
        <AppInput v-model="adjust.effective_on" type="date" :label="t('hr.effective_on')" />
        <AppInput v-model="adjust.reason" class="sm:col-span-2" :label="t('hr.reason')" required />
      </div>
      <template #footer>
        <AppButton @click="adjustOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveAdjustment">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
