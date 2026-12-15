<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import { useToast } from '@/composables/useToast'
import { myLifecycleApi } from '../api'
import type { HrRequest } from '../types'
import { errorMessage, today, usePeople, validationErrors } from '../util'
import DataTable from './DataTable.vue'
import RequestDetails from './RequestDetails.vue'
import StatusBadge from './StatusBadge.vue'

/** Self-service tab: requests to HR. */
const props = defineProps<{ tab: string; nonSaudi: boolean }>()
const { t, options } = usePeople()
const toast = useToast()
const requests = ref<HrRequest[]>([])
const requestOpen = ref(false)
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const request = reactive({
  type: 'profile_update',
  note: '',
  visa: 'single',
  leaves_on: today(),
  returns_on: today(),
  destination: '',
  months: 12,
  subject: '',
  changes: {
    mobile: '',
    email: '',
    address: '',
    emergency_name: '',
    emergency_phone: '',
    marital_status: '',
    bank_name: '',
    iban: '',
  },
})
const requestTypes = computed(() =>
  props.nonSaudi ? ['profile_update', 'exit_reentry', 'final_exit', 'iqama_renewal', 'other'] : ['profile_update', 'other'],
)

async function load(): Promise<void> {
  if (props.tab === 'requests') requests.value = await myLifecycleApi.requests()
}
onMounted(load)
watch(() => props.tab, load)

async function sendRequest(): Promise<void> {
  busy.value = true
  errors.value = {}
  const details: Record<string, unknown> | undefined = (
    {
      exit_reentry: { visa: request.visa, leaves_on: request.leaves_on, returns_on: request.returns_on, destination: request.destination },
      final_exit: { leaves_on: request.leaves_on },
      iqama_renewal: { months: request.months },
      profile_update: { changes: Object.fromEntries(Object.entries(request.changes).filter(([, v]) => v)) },
      other: { subject: request.subject },
    } as Record<string, Record<string, unknown>>
  )[request.type]
  try {
    await myLifecycleApi.sendRequest({ type: request.type, note: request.note, details })
    requestOpen.value = false
    toast.success(t('hr.requests.sent'))
    await load()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

const requestColumns = computed<Column[]>(() => [
  { key: 'type', label: t('hr.requests.type') },
  { key: 'details', label: t('hr.requests.details') },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])
</script>

<template>
  <AppCard v-if="tab === 'requests'" :title="t('hr.me.my_requests_hr')" :padded="false">
    <template #actions
      ><AppButton size="sm" variant="primary" :icon="Plus" @click="requestOpen = true">{{ t('hr.requests.new') }}</AppButton></template
    >
    <DataTable :rows="requests" :columns="requestColumns" :empty-text="t('hr.requests.none')">
      <template #cell-type="{ row }"
        >{{ t(`hr.requests.types.${row.type}`) }} <span class="block text-xs text-muted">{{ row.code }}</span></template
      >
      <template #cell-details="{ row }"><RequestDetails :request="row" /></template>
      <template #cell-status="{ row }">
        <StatusBadge :status="row.status" />
        <span v-if="row.decision_note" class="block text-xs text-muted">{{ row.decision_note }}</span>
      </template>
      <template #cell-actions="{ row }">
        <AppButton v-if="row.status === 'pending'" size="sm" variant="ghost" @click="myLifecycleApi.cancelRequest(row.id).then(load)">{{
          t('common.cancel')
        }}</AppButton>
      </template>
    </DataTable>
  </AppCard>

  <AppDialog v-model:open="requestOpen" :title="t('hr.requests.new')" size="lg">
    <div class="grid gap-4 sm:grid-cols-2">
      <AppSelect
        v-model="request.type"
        class="sm:col-span-2"
        :label="t('hr.requests.type')"
        :options="options('hr.requests.types', requestTypes)"
        :error="errors.type"
      />
      <template v-if="request.type === 'exit_reentry'">
        <AppSelect
          v-model="request.visa"
          :label="t('hr.requests.visa_type')"
          :options="options('hr.requests.visa', ['single', 'multiple'])"
        />
        <AppInput v-model="request.destination" :label="t('hr.travel.destination')" />
        <AppInput v-model="request.leaves_on" type="date" :label="t('hr.travel.departs')" :error="errors['details.leaves_on']" />
        <AppInput v-model="request.returns_on" type="date" :label="t('hr.travel.returns')" :error="errors['details.returns_on']" />
      </template>
      <AppInput
        v-else-if="request.type === 'final_exit'"
        v-model="request.leaves_on"
        type="date"
        :label="t('hr.travel.departs')"
        :error="errors['details.leaves_on']"
      />
      <AppSelect
        v-else-if="request.type === 'iqama_renewal'"
        v-model="request.months"
        :label="t('hr.requests.renew_for')"
        :options="[3, 6, 9, 12].map((n) => ({ value: n, label: t('hr.requests.months', { n }) }))"
      />
      <template v-else-if="request.type === 'profile_update'">
        <p class="text-xs text-muted sm:col-span-2">{{ t('hr.requests.profile_hint') }}</p>
        <AppInput
          v-for="field in ['mobile', 'email', 'emergency_name', 'emergency_phone', 'bank_name', 'iban']"
          :key="field"
          v-model="request.changes[field]"
          :label="t(`hr.requests.fields.${field}`)"
          :error="errors[`details.changes.${field}`]"
          :dir="['iban', 'mobile', 'email', 'emergency_phone'].includes(field) ? 'ltr' : undefined"
        />
        <AppInput v-model="request.changes.address" class="sm:col-span-2" :label="t('hr.requests.fields.address')" />
      </template>
      <AppInput
        v-else
        v-model="request.subject"
        class="sm:col-span-2"
        :label="t('hr.requests.subject')"
        :error="errors['details.subject']"
      />
      <AppInput v-model="request.note" class="sm:col-span-2" :label="t('hr.notes')" />
    </div>
    <template #footer>
      <AppButton @click="requestOpen = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="busy" @click="sendRequest">{{ t('hr.send_request') }}</AppButton>
    </template>
  </AppDialog>
</template>
