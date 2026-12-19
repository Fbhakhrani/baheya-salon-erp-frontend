<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import ChatterButton from '@/modules/chatter/ChatterButton.vue'
import { Check, Paperclip, Plus, X } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { leaveApi } from '../api'
import DataTable from '../components/DataTable.vue'
import LeaveDialog from '../components/LeaveDialog.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { LeaveRequest } from '../types'
import { errorMessage, usePeople } from '../util'

const { t, name, options } = usePeople()
const format = useFormat()
const toast = useToast()
const session = useSession()

const requests = ref<LeaveRequest[]>([])
const status = ref<string | null>('pending')
const loading = ref(true)
const open = ref(false)

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('hr.number'), class: 'w-24 hidden md:table-cell' },
  { key: 'employee', label: t('hr.employee') },
  { key: 'leave_type', label: t('hr.leave_type') },
  { key: 'starts_on', label: t('hr.dates') },
  { key: 'days', label: t('hr.days'), align: 'end' },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  loading.value = true
  requests.value = (await leaveApi.requests({ status: status.value || undefined, per_page: 100 })).data
  loading.value = false
}
onMounted(load)

async function decide(request: LeaveRequest, decision: 'approved' | 'rejected' | 'cancelled'): Promise<void> {
  let note: string | undefined
  if (decision !== 'approved') {
    // Cancelling the note box leaves the request as it is.
    const answer = await ask.note(t('hr.decision_note'))
    if (answer === null) return
    note = answer || undefined
  }
  try {
    await leaveApi.decide(request.id, decision, note)
    toast.success(t(`hr.leave_${decision}`))
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.leave')" :subtitle="t('hr.leave_hint')">
      <template #actions>
        <AppButton v-if="session.can('leave.manage')" variant="primary" :icon="Plus" @click="open = true">{{
          t('hr.record_leave')
        }}</AppButton>
      </template>
    </PageHeader>
    <PeopleTabs />
    <AppCard :padded="false">
      <div class="border-b border-line p-4">
        <AppSelect
          v-model="status"
          class="max-w-xs"
          :options="options('hr.status', ['pending', 'approved', 'rejected', 'cancelled'])"
          :placeholder="t('hr.all')"
          @change="load"
        />
      </div>
      <DataTable :rows="requests" :columns="columns" :loading="loading" :empty-text="t('hr.no_leave')">
        <template #cell-code="{ row }"
          ><span class="inline-flex items-center gap-1"
            ><span class="font-mono text-xs text-muted">{{ row.code }}</span
            ><ChatterButton :id="row.id" type="leave_request" :title="row.code" /></span
        ></template>
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-leave_type="{ row }">
          {{ name(row.leave_type) }}
          <span v-if="row.reason" class="block max-w-60 truncate text-xs text-muted">{{ row.reason }}</span>
        </template>
        <template #cell-starts_on="{ row }">{{ format.date(row.starts_on) }} → {{ format.date(row.ends_on) }}</template>
        <template #cell-days="{ row }"
          ><span class="tabular-nums">{{ Number(row.days) }}</span></template
        >
        <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
        <template #cell-actions="{ row }">
          <span class="inline-flex gap-1">
            <AppButton
              v-if="row.attachment_name"
              size="sm"
              variant="ghost"
              :icon="Paperclip"
              :aria-label="t('hr.attachment')"
              @click="leaveApi.attachment(row.id)"
            />
            <template v-if="row.status === 'pending'">
              <AppButton size="sm" variant="primary" :icon="Check" @click="decide(row, 'approved')">{{ t('hr.approve') }}</AppButton>
              <AppButton size="sm" variant="ghost" :icon="X" @click="decide(row, 'rejected')">{{ t('hr.reject') }}</AppButton>
            </template>
            <AppButton
              v-else-if="row.status === 'approved' && session.can('leave.manage')"
              size="sm"
              variant="ghost"
              @click="decide(row, 'cancelled')"
              >{{ t('hr.cancel_leave') }}</AppButton
            >
          </span>
        </template>
      </DataTable>
    </AppCard>
    <LeaveDialog v-model:open="open" @saved="load" />
  </div>
</template>
