<script setup lang="ts">
import ChatterButton from '@/modules/chatter/ChatterButton.vue'
import { Plus } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { http } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { payrollApi } from '../api'
import DataTable from '../components/DataTable.vue'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Loan } from '../types'
import { errorMessage, thisMonth, usePeople, validationErrors } from '../util'

const { t, name, month, options } = usePeople()
const format = useFormat()
const toast = useToast()
const session = useSession()

const loans = ref<Loan[]>([])
const status = ref<string | null>(null)
const loading = ref(true)
const open = ref(false)
const repayOpen = ref(false)
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const form = reactive({
  employee_id: null as string | null,
  type: 'loan',
  amount: 0,
  instalment: 0,
  first_month: thisMonth(),
  reason: '',
  approve: true,
})
const repay = reactive({ loan: null as Loan | null, amount: 0, month: thisMonth() })

const outstanding = (loan: Loan) => Number(loan.amount) - Number(loan.repayments_sum_amount ?? 0)
const columns = computed<Column[]>(() => [
  { key: 'code', label: t('hr.number'), class: 'w-24 hidden md:table-cell' },
  { key: 'employee', label: t('hr.employee') },
  { key: 'type', label: t('hr.kind') },
  { key: 'amount', label: t('hr.amount'), align: 'end' },
  { key: 'instalment', label: t('hr.instalment'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'outstanding', label: t('hr.outstanding'), align: 'end' },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  loading.value = true
  loans.value = (await payrollApi.loans({ status: status.value || undefined, per_page: 100 })).data
  loading.value = false
}
onMounted(load)

async function save(): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    await payrollApi.createLoan({ ...form, instalment: form.type === 'advance' ? null : form.instalment })
    open.value = false
    await load()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function decide(loan: Loan, decision: 'approved' | 'rejected'): Promise<void> {
  try {
    await payrollApi.decideLoan(loan.id, decision)
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

function openRepay(loan: Loan): void {
  Object.assign(repay, { loan, amount: outstanding(loan), month: thisMonth() })
  repayOpen.value = true
}

async function saveRepay(): Promise<void> {
  busy.value = true
  try {
    await http.post(`/payroll/loans/${repay.loan!.id}/repayments`, { amount: repay.amount, month: repay.month })
    repayOpen.value = false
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
    <PageHeader :title="t('hr.tabs.loans')" :subtitle="t('hr.loans_hint')">
      <template #actions>
        <AppButton v-if="session.can('payroll.manage')" variant="primary" :icon="Plus" @click="open = true">{{
          t('hr.new_loan')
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
      <DataTable :rows="loans" :columns="columns" :loading="loading" :empty-text="t('hr.no_loans')">
        <template #cell-code="{ row }"
          ><span class="inline-flex items-center gap-1"
            ><span class="font-mono text-xs text-muted">{{ row.code }}</span
            ><ChatterButton :id="row.id" type="loan" :title="row.code" /></span
        ></template>
        <template #cell-employee="{ row }">
          {{ name(row.employee) }}
          <span v-if="row.reason" class="block text-xs text-muted">{{ row.reason }}</span>
        </template>
        <template #cell-type="{ row }">
          {{ t(`hr.loan_types.${row.type}`) }}
          <span class="block text-xs text-muted">{{ t('hr.from_month', { month: month(row.first_month) }) }}</span>
        </template>
        <template #cell-amount="{ row }"
          ><span class="tabular-nums">{{ format.money(row.amount) }}</span></template
        >
        <template #cell-instalment="{ row }"
          ><span class="tabular-nums">{{ format.money(row.instalment) }}</span></template
        >
        <template #cell-outstanding="{ row }"
          ><span class="font-medium tabular-nums">{{ format.money(outstanding(row)) }}</span></template
        >
        <template #cell-status="{ row }">
          <StatusBadge v-if="row.status !== 'approved' || outstanding(row) > 0" :status="row.status" />
          <StatusBadge v-else status="paid" prefix="hr.loan_status" />
        </template>
        <template #cell-actions="{ row }">
          <span v-if="session.can('payroll.manage')" class="inline-flex gap-1">
            <template v-if="row.status === 'pending'">
              <AppButton size="sm" variant="primary" @click="decide(row, 'approved')">{{ t('hr.approve') }}</AppButton>
              <AppButton size="sm" variant="ghost" @click="decide(row, 'rejected')">{{ t('hr.reject') }}</AppButton>
            </template>
            <AppButton v-else-if="row.status === 'approved' && outstanding(row) > 0" size="sm" variant="ghost" @click="openRepay(row)">{{
              t('hr.record_repayment')
            }}</AppButton>
          </span>
        </template>
      </DataTable>
    </AppCard>

    <AppDialog v-model:open="open" :title="t('hr.new_loan')">
      <div class="grid gap-4 sm:grid-cols-2">
        <EmployeeSelect v-model="form.employee_id" class="sm:col-span-2" :label="t('hr.employee')" :error="errors.employee_id" required />
        <AppSelect v-model="form.type" :label="t('hr.kind')" :options="options('hr.loan_types', ['loan', 'advance'])" />
        <AppInput v-model="form.first_month" type="month" :label="t('hr.first_month')" :error="errors.first_month" />
        <AppInput v-model="form.amount" type="number" min="1" step="0.01" :label="t('hr.amount')" :error="errors.amount" required />
        <AppInput
          v-if="form.type === 'loan'"
          v-model="form.instalment"
          type="number"
          min="1"
          step="0.01"
          :label="t('hr.instalment')"
          :hint="t('hr.instalment_hint')"
          :error="errors.instalment"
        />
        <AppInput v-model="form.reason" class="sm:col-span-2" :label="t('hr.reason')" />
        <AppCheckbox v-model="form.approve" class="sm:col-span-2" :label="t('hr.approve_now')" />
      </div>
      <template #footer>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="save">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="repayOpen" :title="t('hr.record_repayment')">
      <p class="mb-4 text-sm text-muted">{{ t('hr.repayment_hint') }}</p>
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="repay.amount" type="number" min="0.01" step="0.01" :label="t('hr.amount')" />
        <AppInput v-model="repay.month" type="month" :label="t('hr.month')" />
      </div>
      <template #footer>
        <AppButton @click="repayOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveRepay">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
