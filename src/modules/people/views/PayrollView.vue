<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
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
import ProvisionBooking from '@/modules/accounting/components/ProvisionBooking.vue'
import { servicesApi } from '@/modules/services/api'
import type { Branch } from '@/types/api'
import { payrollApi } from '../api'
import DataTable from '../components/DataTable.vue'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { PayItem, PayrollRun } from '../types'
import { errorMessage, thisMonth, today, usePeople, validationErrors } from '../util'

const { t, name, month: monthName, locale } = usePeople()
const router = useRouter()
const format = useFormat()
const toast = useToast()
const session = useSession()

const view = ref<'runs' | 'items' | 'provisions'>('runs')
const runs = ref<PayrollRun[]>([])
const branches = ref<Branch[]>([])
const loading = ref(true)
const createOpen = ref(false)
const errors = ref<Record<string, string>>({})
const busy = ref(false)
const form = reactive({ month: thisMonth(), branch_id: null as string | null, payment_date: today(), include_commission: true, notes: '' })

const itemsMonth = ref(thisMonth())
const items = ref<PayItem[]>([])
const categories = ref<Record<string, [string, string]>>({})
const itemOpen = ref(false)
const item = reactive({ id: '', employee_id: null as string | null, kind: 'addition', category: 'bonus', amount: 0, description: '' })

const provisions = ref<Awaited<ReturnType<typeof payrollApi.provisions>> | null>(null)

const runColumns = computed<Column[]>(() => [
  { key: 'code', label: t('hr.number'), class: 'w-36' },
  { key: 'month', label: t('hr.month') },
  { key: 'branch', label: t('hr.branch'), class: 'hidden md:table-cell' },
  { key: 'employees', label: t('hr.employees_n'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'gross', label: t('hr.gross'), align: 'end', class: 'hidden lg:table-cell' },
  { key: 'net', label: t('hr.net'), align: 'end' },
  { key: 'status', label: t('common.status') },
])
const itemColumns = computed<Column[]>(() => [
  { key: 'employee', label: t('hr.employee') },
  { key: 'category', label: t('hr.category') },
  { key: 'description', label: t('hr.description'), class: 'hidden md:table-cell' },
  { key: 'amount', label: t('hr.amount'), align: 'end' },
  { key: 'actions', label: '', align: 'end' },
])
const provisionColumns = computed<Column[]>(() => [
  { key: 'employee', label: t('hr.employee') },
  { key: 'service_years', label: t('hr.service'), align: 'end' },
  { key: 'wage', label: t('hr.eos.wage'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'end_of_service', label: t('hr.eos_liability'), align: 'end' },
  { key: 'leave_days', label: t('hr.leave_days'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'leave_pay', label: t('hr.leave_liability'), align: 'end' },
])

async function load(): Promise<void> {
  loading.value = true
  try {
    if (view.value === 'runs') runs.value = (await payrollApi.runs()).data
    if (view.value === 'items') {
      const result = await payrollApi.items(itemsMonth.value)
      items.value = result.data
      categories.value = result.categories
    }
    if (view.value === 'provisions') provisions.value = await payrollApi.provisions()
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  branches.value = await servicesApi.branches()
  await load()
})
watch([view, itemsMonth], load)

async function create(): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    const run = await payrollApi.create({ ...form })
    createOpen.value = false
    await router.push({ name: 'people.payroll.run', params: { id: run.id } })
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

const categoryOptions = computed(() =>
  Object.entries(categories.value)
    .filter(([key]) =>
      item.kind === 'addition'
        ? !['penalty', 'damage', 'deduction', 'absence'].includes(key)
        : ['penalty', 'damage', 'deduction', 'absence', 'other'].includes(key),
    )
    .map(([value, [en, ar]]) => ({ value, label: locale.value === 'ar' ? ar : en })),
)
const categoryName = (key: string) => (categories.value[key] ? categories.value[key][locale.value === 'ar' ? 1 : 0] : key)

function editItem(row: PayItem | null): void {
  Object.assign(
    item,
    row
      ? {
          id: row.id,
          employee_id: row.employee_id,
          kind: row.kind,
          category: row.category,
          amount: Number(row.amount),
          description: row.description ?? '',
        }
      : { id: '', employee_id: null, kind: 'addition', category: 'bonus', amount: 0, description: '' },
  )
  errors.value = {}
  itemOpen.value = true
}

async function saveItem(): Promise<void> {
  busy.value = true
  try {
    const { id, ...values } = item
    await payrollApi.saveItem({ ...values, month: itemsMonth.value }, id || undefined)
    itemOpen.value = false
    await load()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function removeItem(row: PayItem): Promise<void> {
  if (!(await ask.confirm(t('hr.confirm_delete')))) return
  try {
    await payrollApi.removeItem(row.id)
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.payroll')" :subtitle="t('hr.payroll_hint')">
      <template #actions>
        <AppButton v-if="view === 'runs' && session.can('payroll.manage')" variant="primary" :icon="Plus" @click="createOpen = true">{{
          t('hr.new_payroll')
        }}</AppButton>
        <AppButton v-if="view === 'items' && session.can('payroll.manage')" variant="primary" :icon="Plus" @click="editItem(null)">{{
          t('hr.add_item')
        }}</AppButton>
      </template>
    </PageHeader>
    <PeopleTabs />

    <div class="mb-5 flex gap-2">
      <button
        v-for="key in ['runs', 'items', 'provisions'] as const"
        :key="key"
        type="button"
        class="rounded-full px-4 py-1.5 text-sm"
        :class="view === key ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-surface-muted'"
        @click="view = key"
      >
        {{ t(`hr.payroll_views.${key}`) }}
      </button>
    </div>

    <AppCard v-if="view === 'runs'" :padded="false">
      <DataTable
        :rows="runs"
        :columns="runColumns"
        :loading="loading"
        :empty-text="t('hr.no_payroll')"
        clickable
        @row-click="(row) => router.push({ name: 'people.payroll.run', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-month="{ row }">{{ monthName(row.month) }}</template>
        <template #cell-branch="{ row }">{{ name(row.branch) || t('hr.all_branches') }}</template>
        <template #cell-gross="{ row }"
          ><span class="tabular-nums">{{ format.money(row.gross) }}</span></template
        >
        <template #cell-net="{ row }"
          ><span class="font-medium tabular-nums">{{ format.money(row.net) }}</span></template
        >
        <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      </DataTable>
    </AppCard>

    <AppCard v-else-if="view === 'items'" :padded="false">
      <div class="flex flex-wrap items-end gap-3 border-b border-line p-4">
        <AppInput v-model="itemsMonth" type="month" class="w-44" :label="t('hr.month')" />
        <p class="text-sm text-muted">{{ t('hr.items_hint') }}</p>
      </div>
      <DataTable :rows="items" :columns="itemColumns" :loading="loading" :empty-text="t('hr.no_items')">
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-category="{ row }">{{ categoryName(row.category) }}</template>
        <template #cell-description="{ row }">{{ row.description || '—' }}</template>
        <template #cell-amount="{ row }">
          <span class="tabular-nums" :class="row.kind === 'deduction' ? 'text-danger' : 'text-success'"
            >{{ row.kind === 'deduction' ? '−' : '+' }}{{ format.money(row.amount) }}</span
          >
        </template>
        <template #cell-actions="{ row }">
          <span v-if="!row.payslip_id && session.can('payroll.manage')" class="inline-flex gap-1">
            <AppButton size="sm" variant="ghost" @click="editItem(row)">{{ t('common.edit') }}</AppButton>
            <AppButton size="sm" variant="ghost" :icon="Trash2" :aria-label="t('common.delete')" @click="removeItem(row)" />
          </span>
          <span v-else-if="row.payslip_id" class="text-xs text-muted">{{ t('hr.in_payslip') }}</span>
        </template>
      </DataTable>
    </AppCard>

    <AppCard v-else :padded="false">
      <div v-if="provisions" class="grid gap-4 border-b border-line p-4 sm:grid-cols-3">
        <div>
          <p class="text-xs text-muted">{{ t('hr.as_of') }}</p>
          <p class="font-medium">{{ format.date(provisions.as_of) }}</p>
        </div>
        <div>
          <p class="text-xs text-muted">{{ t('hr.eos_liability') }}</p>
          <p class="text-xl font-semibold tabular-nums">{{ format.money(provisions.totals.end_of_service) }}</p>
        </div>
        <div>
          <p class="text-xs text-muted">{{ t('hr.leave_liability') }}</p>
          <p class="text-xl font-semibold tabular-nums">{{ format.money(provisions.totals.leave_pay) }}</p>
        </div>
      </div>
      <DataTable :rows="(provisions?.data ?? []).map((r) => ({ ...r, id: r.employee.id }))" :columns="provisionColumns" :loading="loading">
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-service_years="{ row }"
          ><span class="tabular-nums">{{ row.service_years.toFixed(2) }}</span></template
        >
        <template #cell-wage="{ row }"
          ><span class="tabular-nums">{{ format.money(row.wage) }}</span></template
        >
        <template #cell-end_of_service="{ row }"
          ><span class="tabular-nums">{{ format.money(row.end_of_service) }}</span></template
        >
        <template #cell-leave_days="{ row }"
          ><span class="tabular-nums">{{ row.leave_days?.toFixed(1) ?? '—' }}</span></template
        >
        <template #cell-leave_pay="{ row }"
          ><span class="tabular-nums">{{ row.leave_pay === null ? '—' : format.money(row.leave_pay) }}</span></template
        >
      </DataTable>
      <p class="p-4 text-xs text-muted">{{ t('hr.provisions_hint') }}</p>
    </AppCard>
    <ProvisionBooking v-if="view === 'provisions' && session.can('accounting.view')" class="mt-6" />

    <AppDialog v-model:open="createOpen" :title="t('hr.new_payroll')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="form.month" type="month" :label="t('hr.month')" :error="errors.month" required />
        <AppInput v-model="form.payment_date" type="date" :label="t('hr.payment_date')" :error="errors.payment_date" />
        <AppSelect
          v-model="form.branch_id"
          class="sm:col-span-2"
          :label="t('hr.branch')"
          :options="branches.map((b) => ({ value: b.id as string | null, label: name(b) }))"
          :placeholder="t('hr.all_branches')"
          :error="errors.branch_id"
        />
        <AppCheckbox
          v-model="form.include_commission"
          class="sm:col-span-2"
          :label="t('hr.include_commission')"
          :description="t('hr.include_commission_hint')"
        />
        <AppInput v-model="form.notes" class="sm:col-span-2" :label="t('hr.notes')" />
      </div>
      <p class="mt-4 text-xs text-muted">{{ t('hr.payroll_create_hint') }}</p>
      <template #footer>
        <AppButton @click="createOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="create">{{ t('hr.calculate') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="itemOpen" :title="item.id ? t('hr.edit_item') : t('hr.add_item')">
      <div class="grid gap-4 sm:grid-cols-2">
        <EmployeeSelect v-model="item.employee_id" class="sm:col-span-2" :label="t('hr.employee')" :error="errors.employee_id" required />
        <AppSelect
          v-model="item.kind"
          :label="t('hr.kind')"
          :options="[
            { value: 'addition', label: t('hr.addition') },
            { value: 'deduction', label: t('hr.deduction') },
          ]"
          @change="item.category = categoryOptions[0]?.value ?? 'other'"
        />
        <AppSelect v-model="item.category" :label="t('hr.category')" :options="categoryOptions" :error="errors.category" />
        <AppInput v-model="item.amount" type="number" min="0" step="0.01" :label="t('hr.amount')" :error="errors.amount" required />
        <AppInput v-model="item.description" :label="t('hr.description')" :error="errors.description" />
      </div>
      <p v-if="item.kind === 'deduction'" class="mt-3 text-xs text-muted">{{ t('hr.deduction_hint') }}</p>
      <template #footer>
        <AppButton @click="itemOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveItem">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
