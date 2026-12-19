<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Plus, Printer } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { lifecycleApi } from '../api'
import DataTable from '../components/DataTable.vue'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Disciplinary } from '../types'
import { errorMessage, today, usePeople, validationErrors } from '../util'

const { t, name, options, day } = usePeople()
const format = useFormat()
const toast = useToast()
const ACTIONS = ['written_warning', 'fine', 'suspension', 'deferral_of_increment', 'deferral_of_promotion', 'dismissal'] as const

const rows = ref<Disciplinary[]>([])
const status = ref<string | null>(null)
const loading = ref(true)
const open = ref(false)
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const current = ref<Disciplinary | null>(null)
const form = reactive({
  employee_id: null as string | null,
  violation: '',
  details: '',
  occurred_on: today(),
  discovered_on: today(),
  action: 'written_warning',
  days: null as number | null,
  hearing_on: '',
  employee_statement: '',
})
const paysPenalty = computed(() => form.action === 'fine' || form.action === 'suspension')

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('hr.number'), class: 'w-28 hidden md:table-cell' },
  { key: 'employee', label: t('hr.employee') },
  { key: 'action', label: t('hr.discipline.penalty') },
  { key: 'occurred_on', label: t('hr.discipline.occurred_on'), class: 'hidden lg:table-cell' },
  { key: 'amount', label: t('hr.amount'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  loading.value = true
  rows.value = (await lifecycleApi.disciplinary({ status: status.value || undefined, per_page: 200 })).data
  loading.value = false
}
onMounted(load)

function edit(row: Disciplinary | null): void {
  current.value = row
  Object.assign(form, {
    employee_id: row?.employee_id ?? null,
    violation: row?.violation ?? '',
    details: row?.details ?? '',
    occurred_on: day(row?.occurred_on) || today(),
    discovered_on: day(row?.discovered_on) || today(),
    action: row?.action ?? 'written_warning',
    days: row?.days ? Number(row.days) : null,
    hearing_on: day(row?.hearing_on),
    employee_statement: row?.employee_statement ?? '',
  })
  errors.value = {}
  open.value = true
}

async function save(issue: boolean): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    const { employee_id, ...values } = form
    const payload = { ...values, hearing_on: values.hearing_on || null, days: paysPenalty.value ? values.days : null }
    const saved = await lifecycleApi.savePenalty(current.value ? payload : { ...payload, employee_id }, current.value?.id)
    if (issue) await lifecycleApi.penaltyAction(saved.id, 'issue')
    open.value = false
    toast.success(issue ? t('hr.discipline.issued') : t('hr.saved'))
    await load()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function cancel(row: Disciplinary): Promise<void> {
  if (!(await ask.confirm(t('hr.discipline.confirm_cancel')))) return
  try {
    await lifecycleApi.penaltyAction(row.id, 'cancel')
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.disciplinary')" :subtitle="t('hr.discipline.hint')">
      <template #actions>
        <AppButton variant="primary" :icon="Plus" @click="edit(null)">{{ t('hr.discipline.new') }}</AppButton>
      </template>
    </PageHeader>
    <PeopleTabs />
    <AppCard :padded="false">
      <div class="border-b border-line p-4">
        <AppSelect
          v-model="status"
          class="max-w-xs"
          :options="options('hr.status', ['draft', 'issued', 'acknowledged', 'cancelled'])"
          :placeholder="t('hr.all')"
          @change="load"
        />
      </div>
      <DataTable :rows="rows" :columns="columns" :loading="loading" :empty-text="t('hr.discipline.none')">
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-employee="{ row }">
          {{ name(row.employee) }}
          <span class="block max-w-64 truncate text-xs text-muted">{{ row.violation }}</span>
        </template>
        <template #cell-action="{ row }">
          {{ t(`hr.discipline.actions.${row.action}`) }}
          <span v-if="row.days" class="text-xs text-muted"> · {{ t('hr.discipline.days_n', { n: Number(row.days) }) }}</span>
        </template>
        <template #cell-occurred_on="{ row }">{{ format.date(row.occurred_on) }}</template>
        <template #cell-amount="{ row }"
          ><span class="tabular-nums">{{ row.amount ? format.money(row.amount) : '—' }}</span></template
        >
        <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
        <template #cell-actions="{ row }">
          <span class="inline-flex gap-1">
            <AppButton v-if="row.status === 'draft'" size="sm" variant="ghost" @click="edit(row)">{{ t('common.edit') }}</AppButton>
            <AppButton
              v-if="row.status !== 'draft' && row.status !== 'cancelled'"
              size="sm"
              variant="ghost"
              :icon="Printer"
              :to="{ name: 'print.penalty', params: { id: row.id } }"
              >{{ t('hr.print') }}</AppButton
            >
            <AppButton v-if="row.status !== 'cancelled'" size="sm" variant="ghost" @click="cancel(row)">{{ t('common.cancel') }}</AppButton>
          </span>
        </template>
      </DataTable>
    </AppCard>

    <AppDialog v-model:open="open" :title="current ? current.code : t('hr.discipline.new')" size="lg">
      <div class="grid gap-4 sm:grid-cols-2">
        <EmployeeSelect
          v-if="!current"
          v-model="form.employee_id"
          class="sm:col-span-2"
          :label="t('hr.employee')"
          :error="errors.employee_id"
          required
        />
        <AppInput v-model="form.violation" class="sm:col-span-2" :label="t('hr.discipline.violation')" :error="errors.violation" required />
        <AppTextarea v-model="form.details" class="sm:col-span-2" :label="t('hr.discipline.investigation')" :rows="3" />
        <AppInput v-model="form.occurred_on" type="date" :label="t('hr.discipline.occurred_on')" :error="errors.occurred_on" />
        <AppInput
          v-model="form.discovered_on"
          type="date"
          :label="t('hr.discipline.discovered_on')"
          :hint="t('hr.discipline.discovered_hint')"
          :error="errors.discovered_on"
        />
        <AppSelect
          v-model="form.action"
          :label="t('hr.discipline.penalty')"
          :options="options('hr.discipline.actions', ACTIONS)"
          :error="errors.action"
        />
        <AppInput
          v-if="paysPenalty"
          v-model="form.days"
          type="number"
          min="0.5"
          max="5"
          step="0.5"
          :label="t('hr.discipline.days')"
          :hint="t('hr.discipline.days_hint')"
          :error="errors.days"
        />
        <AppInput
          v-model="form.hearing_on"
          type="date"
          :label="t('hr.discipline.hearing_on')"
          :hint="t('hr.discipline.hearing_hint')"
          :error="errors.hearing_on"
        />
        <AppTextarea v-model="form.employee_statement" class="sm:col-span-2" :label="t('hr.discipline.statement')" :rows="3" />
      </div>
      <p v-if="errors.issued_on" class="mt-3 text-sm text-danger">{{ errors.issued_on }}</p>
      <p class="mt-3 text-xs text-muted">{{ t('hr.discipline.law') }}</p>
      <template #footer>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton :loading="busy" @click="save(false)">{{ t('hr.discipline.save_draft') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="save(true)">{{ t('hr.discipline.issue') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
