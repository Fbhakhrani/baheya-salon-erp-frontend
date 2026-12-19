<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import ChatterButton from '@/modules/chatter/ChatterButton.vue'
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { lifecycleApi } from '../api'
import DataTable from '../components/DataTable.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import RequestDetails from '../components/RequestDetails.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { HrRequest } from '../types'
import { errorMessage, usePeople } from '../util'

const { t, name, options } = usePeople()
const format = useFormat()
const toast = useToast()
const session = useSession()
const rows = ref<HrRequest[]>([])
const status = ref<string | null>('pending')
const type = ref<string | null>(null)
const loading = ref(true)

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('hr.number'), class: 'w-28 hidden md:table-cell' },
  { key: 'employee', label: t('hr.employee') },
  { key: 'type', label: t('hr.requests.type') },
  { key: 'details', label: t('hr.requests.details') },
  { key: 'created_at', label: t('hr.requested_on'), class: 'hidden lg:table-cell' },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  loading.value = true
  rows.value = (await lifecycleApi.requests({ status: status.value || undefined, type: type.value || undefined, per_page: 200 })).data
  loading.value = false
}
onMounted(load)

async function decide(row: HrRequest, decision: string): Promise<void> {
  let note: string | undefined
  if (decision === 'rejected') {
    const answer = await ask.note(t('hr.reject_reason'))
    if (answer === null) return
    note = answer || undefined
  }
  try {
    await lifecycleApi.decideRequest(row.id, decision, note)
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.requests')" :subtitle="t('hr.requests.hint')" />
    <PeopleTabs />
    <AppCard :padded="false">
      <div class="flex flex-wrap gap-3 border-b border-line p-4">
        <AppSelect
          v-model="status"
          class="w-48"
          :options="options('hr.status', ['pending', 'approved', 'done', 'rejected', 'cancelled'])"
          :placeholder="t('hr.all')"
          @change="load"
        />
        <AppSelect
          v-model="type"
          class="w-56"
          :options="options('hr.requests.types', ['exit_reentry', 'final_exit', 'iqama_renewal', 'profile_update', 'other'])"
          :placeholder="t('hr.requests.all_types')"
          @change="load"
        />
      </div>
      <DataTable :rows="rows" :columns="columns" :loading="loading" :empty-text="t('hr.requests.none')">
        <template #cell-code="{ row }"
          ><span class="inline-flex items-center gap-1"
            ><span class="font-mono text-xs text-muted">{{ row.code }}</span
            ><ChatterButton :id="row.id" type="hr_request" :title="row.code" /></span
        ></template>
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-type="{ row }">{{ t(`hr.requests.types.${row.type}`) }}</template>
        <template #cell-details="{ row }"><RequestDetails :request="row" /></template>
        <template #cell-created_at="{ row }">{{ format.date(row.created_at) }}</template>
        <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
        <template #cell-actions="{ row }">
          <span v-if="session.can('hr.manage')" class="inline-flex gap-1">
            <template v-if="row.status === 'pending'">
              <AppButton size="sm" variant="primary" @click="decide(row, 'approved')">{{ t('hr.approve') }}</AppButton>
              <AppButton size="sm" variant="ghost" @click="decide(row, 'rejected')">{{ t('hr.reject') }}</AppButton>
            </template>
            <AppButton v-else-if="row.status === 'approved'" size="sm" @click="decide(row, 'done')">{{
              t('hr.requests.mark_done')
            }}</AppButton>
          </span>
        </template>
      </DataTable>
    </AppCard>
  </div>
</template>
