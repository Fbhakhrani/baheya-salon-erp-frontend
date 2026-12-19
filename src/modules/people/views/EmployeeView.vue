<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Download, FileText, LogOut, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { attendanceApi, hrApi, leaveApi, lifecycleApi } from '../api'
import ChecklistPanel from '../components/ChecklistPanel.vue'
import ContractFields, { type ContractInput } from '../components/ContractFields.vue'
import EmployeeCustody from '@/modules/inventory/components/EmployeeCustody.vue'
import DataTable from '../components/DataTable.vue'
import DocumentDialog from '../components/DocumentDialog.vue'
import LeaveDialog from '../components/LeaveDialog.vue'
import LetterDialog from '../components/LetterDialog.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import SettlementDialog from '../components/SettlementDialog.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { AttendanceDay, Checklist, Disciplinary, Employee, EmployeeDocument, LeaveBalances, LeaveRequest, Named } from '../types'
import { errorMessage, today, usePeople, validationErrors } from '../util'

const props = defineProps<{ id: string }>()

const { t, name, country, time, minutes } = usePeople()
const route = useRoute()
const router = useRouter()
const session = useSession()
const format = useFormat()
const toast = useToast()

const employee = ref<Employee | null>(null)
const tab = ref(String(route.query.tab ?? 'overview'))
const balances = ref<LeaveBalances | null>(null)
const requests = ref<LeaveRequest[]>([])
const days = ref<AttendanceDay[]>([])
const checklists = ref<Checklist[]>([])
const penalties = ref<Disciplinary[]>([])
const allowanceTypes = ref<Named[]>([])

const documentOpen = ref(false)
const editingDocument = ref<EmployeeDocument | null>(null)
const leaveOpen = ref(false)
const letterOpen = ref(false)
const settlementOpen = ref(false)
const contractOpen = ref(false)
const adjustOpen = ref(false)
const contractErrors = ref<Record<string, string>>({})
const busy = ref(false)
const adjust = reactive({ days: 0, reason: '', effective_on: today() })
const contract = ref<ContractInput>(blankContract())

const tabs = computed(() =>
  [
    { key: 'overview', label: t('hr.tabs.overview') },
    { key: 'contracts', label: t('hr.contracts') },
    { key: 'documents', label: t('hr.documents') },
    { key: 'leave', label: t('hr.tabs.leave') },
    session.can('attendance.view') ? { key: 'attendance', label: t('hr.tabs.attendance') } : null,
    { key: 'checklists', label: t('hr.checklist.title') },
    session.can('hr.disciplinary') ? { key: 'disciplinary', label: t('hr.tabs.disciplinary') } : null,
    session.can('inventory.view') || session.can('hr.view') ? { key: 'custody', label: t('custody.tab') } : null,
  ].filter((x): x is { key: string; label: string } => !!x),
)

function blankContract(): ContractInput {
  const current = employee.value?.contract
  return {
    type: current?.type ?? 'indefinite',
    starts_on: today(),
    ends_on: null,
    probation_days: 0,
    annual_leave_days: current?.annual_leave_days ?? 21,
    weekly_days: current?.weekly_days ?? 6,
    daily_hours: current?.daily_hours ?? 8,
    basic_salary: current?.salary?.basic ?? '',
    housing_allowance: current?.salary?.housing ?? 0,
    housing_in_kind: current?.salary?.housing_in_kind ?? false,
    transport_allowance: current?.salary?.transport ?? 0,
    qiwa_number: current?.qiwa_number ?? null,
    allowances: (current?.salary?.allowances ?? []).map((a) => ({ allowance_type_id: a.allowance_type_id, amount: a.amount })),
  }
}

async function load(): Promise<void> {
  employee.value = await hrApi.get(props.id)
}

async function loadTab(): Promise<void> {
  void router.replace({ query: { ...route.query, tab: tab.value } })
  if (tab.value === 'leave') {
    ;[balances.value, requests.value] = await Promise.all([
      leaveApi.balances(props.id),
      leaveApi.requests({ employee_id: props.id, per_page: 50 }).then((p) => p.data),
    ])
  }
  if (tab.value === 'checklists') checklists.value = await lifecycleApi.employeeChecklists(props.id)
  if (tab.value === 'disciplinary') penalties.value = (await lifecycleApi.disciplinary({ employee_id: props.id })).data
  if (tab.value === 'attendance') {
    const to = today()
    const from = new Date(Date.parse(to) - 30 * 86400000).toISOString().slice(0, 10)
    days.value = (await attendanceApi.days({ employee_id: props.id, from, to })).reverse()
  }
}

onMounted(async () => {
  await load()
  await loadTab()
  if (session.can('hr.salaries')) allowanceTypes.value = await hrApi.list('allowance-types')
})
watch(tab, loadTab)

const documentColumns = computed<Column[]>(() => [
  { key: 'type', label: t('hr.document_type') },
  { key: 'number', label: t('hr.document_number'), class: 'hidden sm:table-cell' },
  { key: 'expires_on', label: t('hr.expires_on') },
  { key: 'actions', label: '', align: 'end' },
])
const requestColumns = computed<Column[]>(() => [
  { key: 'leave_type', label: t('hr.leave_type') },
  { key: 'starts_on', label: t('hr.dates') },
  { key: 'days', label: t('hr.days'), align: 'end' },
  { key: 'status', label: t('common.status') },
])
const dayColumns = computed<Column[]>(() => [
  { key: 'date', label: t('hr.date') },
  { key: 'status', label: t('common.status') },
  { key: 'first_in', label: t('hr.in_out') },
  { key: 'late_minutes', label: t('hr.late'), class: 'hidden sm:table-cell' },
  { key: 'overtime_minutes', label: t('hr.overtime'), class: 'hidden sm:table-cell' },
])

function editDocument(doc: EmployeeDocument | null): void {
  editingDocument.value = doc
  documentOpen.value = true
}

async function removeDocument(doc: EmployeeDocument): Promise<void> {
  if (!(await confirmAction(t('hr.confirm_delete_document')))) return
  await hrApi.removeDocument(props.id, doc.id)
  await load()
}

function confirmAction(message: string): Promise<boolean> {
  return ask.confirm(message)
}

function openContract(): void {
  contract.value = blankContract()
  contractErrors.value = {}
  contractOpen.value = true
}

async function saveContract(): Promise<void> {
  busy.value = true
  try {
    await hrApi.addContract(props.id, { ...contract.value })
    contractOpen.value = false
    toast.success(t('hr.contract_saved'))
    await load()
  } catch (error) {
    contractErrors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function removeContract(id: string): Promise<void> {
  if (!(await confirmAction(t('hr.confirm_delete_contract')))) return
  try {
    await hrApi.removeContract(props.id, id)
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

async function saveAdjustment(): Promise<void> {
  busy.value = true
  try {
    const annual = balances.value?.types.find((x) => x.key === 'annual')
    await leaveApi.adjust(props.id, { ...adjust, leave_type_id: annual?.id })
    adjustOpen.value = false
    await loadTab()
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

const e = computed(() => employee.value!)
const activeSeparation = computed(() => employee.value?.separations?.find((s) => s.status !== 'paid') ?? employee.value?.separations?.[0])
</script>

<template>
  <div>
    <PageLoader v-if="!employee" />
    <template v-else>
      <PageHeader :title="name(e)" :subtitle="`${e.code} · ${name(e.position) || t('hr.no_position')} · ${name(e.branch)}`">
        <template #actions>
          <StatusBadge :status="e.status" />
          <AppButton v-if="session.can('hr.manage')" :icon="FileText" @click="letterOpen = true">{{ t('hr.issue_letter') }}</AppButton>
          <AppButton v-if="session.can('hr.manage')" :icon="Pencil" :to="{ name: 'people.employees.edit', params: { id } }">{{
            t('common.edit')
          }}</AppButton>
          <AppButton v-if="activeSeparation" :to="{ name: 'people.settlement', params: { id: activeSeparation.id } }">{{
            t('hr.view_settlement')
          }}</AppButton>
          <AppButton
            v-else-if="session.can('hr.separations') && e.status !== 'left'"
            variant="danger"
            :icon="LogOut"
            @click="settlementOpen = true"
            >{{ t('hr.end_of_service') }}</AppButton
          >
        </template>
      </PageHeader>
      <PeopleTabs />

      <div v-tab-bar class="mb-5 tab-bar gap-2">
        <button
          v-for="item in tabs"
          :key="item.key"
          type="button"
          class="rounded-full px-4 py-1.5 text-sm whitespace-nowrap"
          :class="tab === item.key ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-surface-muted'"
          :data-active="tab === item.key"
          @click="tab = item.key"
        >
          {{ item.label }}
        </button>
      </div>

      <div v-if="tab === 'overview'" class="grid gap-5 lg:grid-cols-3">
        <AppCard :title="t('hr.job')">
          <dl class="space-y-3 text-sm">
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.department') }}</dt>
              <dd>{{ name(e.department) || '—' }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.manager') }}</dt>
              <dd>{{ name(e.manager) || '—' }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.hired_on') }}</dt>
              <dd>{{ format.date(e.hired_on) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.service') }}</dt>
              <dd>{{ t('hr.eos.years', { n: e.service_years.toFixed(1) }) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.employment_type') }}</dt>
              <dd>{{ t(`hr.employment_types.${e.employment_type}`) }}</dd>
            </div>
            <div v-if="e.left_on" class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.left_on') }}</dt>
              <dd>{{ format.date(e.left_on) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.user_account') }}</dt>
              <dd>{{ e.user?.email ?? t('hr.no_login') }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.staff_member') }}</dt>
              <dd>{{ name(e.staff_member) || '—' }}</dd>
            </div>
          </dl>
        </AppCard>
        <AppCard :title="t('hr.personal')">
          <dl class="space-y-3 text-sm">
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.nationality') }}</dt>
              <dd>{{ country(e.nationality) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t(`hr.id_types.${e.id_type}`) }}</dt>
              <dd dir="ltr">{{ e.id_number || '—' }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.gender') }}</dt>
              <dd>{{ t(`hr.genders.${e.gender}`) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.birth_date') }}</dt>
              <dd>{{ format.date(e.birth_date) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.mobile') }}</dt>
              <dd dir="ltr">{{ format.phone(e.mobile) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.email') }}</dt>
              <dd class="truncate">{{ e.email || '—' }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.emergency_name') }}</dt>
              <dd>
                {{ e.emergency_name || '—' }} <span v-if="e.emergency_phone" dir="ltr">{{ e.emergency_phone }}</span>
              </dd>
            </div>
          </dl>
        </AppCard>
        <AppCard :title="t('hr.pay_and_gosi')">
          <dl class="space-y-3 text-sm">
            <template v-if="e.contract?.salary">
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('hr.basic_salary') }}</dt>
                <dd class="tabular-nums">{{ format.money(e.contract.salary.basic) }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('hr.housing_allowance') }}</dt>
                <dd class="tabular-nums">
                  {{ e.contract.salary.housing_in_kind ? t('hr.in_kind') : format.money(e.contract.salary.housing) }}
                </dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('hr.transport_allowance') }}</dt>
                <dd class="tabular-nums">{{ format.money(e.contract.salary.transport) }}</dd>
              </div>
              <div v-for="a in e.contract.salary.allowances ?? []" :key="a.allowance_type_id" class="flex justify-between gap-3">
                <dt class="text-muted">{{ name(a) }}</dt>
                <dd class="tabular-nums">{{ format.money(a.amount) }}</dd>
              </div>
              <div class="flex justify-between gap-3 border-t border-line pt-2 font-semibold">
                <dt>{{ t('hr.monthly_total') }}</dt>
                <dd class="tabular-nums">{{ format.money(e.contract.salary.gross ?? 0) }}</dd>
              </div>
              <div class="flex justify-between gap-3">
                <dt class="text-muted">{{ t('hr.gosi_wage') }}</dt>
                <dd class="tabular-nums">{{ format.money(e.contract.salary.gosi_wage ?? 0) }}</dd>
              </div>
            </template>
            <p v-else class="text-muted">{{ t('hr.salary_hidden') }}</p>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.gosi_scheme') }}</dt>
              <dd>{{ t(`hr.gosi_schemes.${e.gosi_scheme}`) }}</dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.payment_method') }}</dt>
              <dd>{{ t(`hr.payment_methods.${e.payment_method}`) }}</dd>
            </div>
            <div v-if="e.iban" class="flex justify-between gap-3">
              <dt class="text-muted">{{ t('hr.iban') }}</dt>
              <dd dir="ltr" class="font-mono text-xs">{{ e.iban }}</dd>
            </div>
          </dl>
        </AppCard>
      </div>

      <AppCard v-else-if="tab === 'contracts'" :title="t('hr.contracts')">
        <template #actions>
          <AppButton v-if="session.can('hr.manage') && session.can('hr.salaries')" size="sm" :icon="Plus" @click="openContract">{{
            t('hr.new_contract')
          }}</AppButton>
        </template>
        <p class="mb-4 text-sm text-muted">{{ t('hr.contracts_hint') }}</p>
        <ul class="space-y-3">
          <li v-for="(c, index) in e.contracts ?? []" :key="c.id" class="rounded-lg border border-line p-4 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="font-medium">
                {{ t(`hr.contract_types.${c.type}`) }} · {{ format.date(c.starts_on)
                }}<template v-if="c.ends_on"> → {{ format.date(c.ends_on) }}</template>
                <span v-if="index === 0" class="ms-2 rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">{{ t('hr.current') }}</span>
              </p>
              <AppButton
                v-if="(e.contracts?.length ?? 0) > 1 && session.can('hr.salaries') && session.can('hr.manage')"
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="removeContract(c.id)"
              />
            </div>
            <p class="mt-1 text-muted">
              {{
                t('hr.contract_summary', {
                  probation: c.probation_days,
                  leave: c.annual_leave_days,
                  days: c.weekly_days,
                  hours: c.daily_hours,
                })
              }}
            </p>
            <p v-if="c.salary" class="mt-1 tabular-nums">
              {{ t('hr.basic_salary') }} {{ format.money(c.salary.basic) }} · {{ t('hr.housing_allowance') }}
              {{ c.salary.housing_in_kind ? t('hr.in_kind') : format.money(c.salary.housing) }} · {{ t('hr.monthly_total') }}
              <strong>{{ format.money(c.salary.gross ?? 0) }}</strong>
            </p>
          </li>
        </ul>
      </AppCard>

      <AppCard v-else-if="tab === 'documents'" :title="t('hr.documents')" :padded="false">
        <template #actions>
          <AppButton v-if="session.can('hr.manage')" size="sm" :icon="Plus" @click="editDocument(null)">{{
            t('hr.add_document')
          }}</AppButton>
        </template>
        <DataTable :rows="e.documents ?? []" :columns="documentColumns" :empty-text="t('hr.no_documents')">
          <template #cell-type="{ row }">{{ t(`hr.document_types.${row.type}`) }}</template>
          <template #cell-number="{ row }"
            ><span dir="ltr">{{ row.number || '—' }}</span></template
          >
          <template #cell-expires_on="{ row }">
            {{ format.date(row.expires_on) }}
            <span
              v-if="row.days_left !== null && row.days_left <= 60"
              class="ms-1 text-xs"
              :class="row.days_left < 0 ? 'text-danger' : 'text-warning'"
            >
              ({{ row.days_left < 0 ? t('hr.expired') : t('hr.days_left', { n: row.days_left }) }})
            </span>
          </template>
          <template #cell-actions="{ row }">
            <span class="inline-flex gap-1">
              <AppButton
                v-if="row.has_file"
                size="sm"
                variant="ghost"
                :icon="Download"
                :aria-label="t('hr.download')"
                @click="hrApi.downloadDocument(id, row.id)"
              />
              <AppButton
                v-if="session.can('hr.manage')"
                size="sm"
                variant="ghost"
                :icon="Pencil"
                :aria-label="t('common.edit')"
                @click="editDocument(row)"
              />
              <AppButton
                v-if="session.can('hr.manage')"
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="removeDocument(row)"
              />
            </span>
          </template>
        </DataTable>
      </AppCard>

      <div v-else-if="tab === 'leave'" class="grid gap-5 lg:grid-cols-3">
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

      <AppCard v-else-if="tab === 'attendance'" :title="t('hr.last_30_days')" :padded="false">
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

      <div v-else-if="tab === 'checklists'" class="grid gap-5 lg:grid-cols-2">
        <AppCard v-for="list in checklists" :key="list.id" :title="t(`hr.checklist.kinds.${list.kind}`)">
          <ChecklistPanel :checklist="list" @changed="loadTab" />
        </AppCard>
        <AppCard v-if="session.can('hr.manage')" :title="t('hr.checklist.start_title')">
          <p class="mb-3 text-sm text-muted">{{ t('hr.checklist.start_hint') }}</p>
          <div class="flex flex-wrap gap-2">
            <AppButton
              v-for="k in ['onboarding', 'offboarding']"
              :key="k"
              size="sm"
              :icon="Plus"
              @click="lifecycleApi.startChecklist(id, k).then(loadTab)"
            >
              {{ t(`hr.checklist.kinds.${k}`) }}
            </AppButton>
          </div>
        </AppCard>
      </div>

      <EmployeeCustody v-else-if="tab === 'custody'" :employee-id="id" />
      <AppCard v-else-if="tab === 'disciplinary'" :title="t('hr.tabs.disciplinary')" :padded="false">
        <p v-if="!penalties.length" class="p-5 text-sm text-muted">{{ t('hr.discipline.none') }}</p>
        <ul v-else class="divide-y divide-line">
          <li v-for="p in penalties" :key="p.id" class="flex items-center justify-between gap-3 px-5 py-3 text-sm">
            <span>
              <span class="block font-medium">{{ t(`hr.discipline.actions.${p.action}`) }} · {{ p.violation }}</span>
              <span class="text-xs text-muted">{{ p.code }} · {{ format.date(p.issued_on ?? p.occurred_on) }}</span>
            </span>
            <StatusBadge :status="p.status" />
          </li>
        </ul>
      </AppCard>

      <DocumentDialog v-model:open="documentOpen" :employee-id="id" :document="editingDocument" @saved="load" />
      <LeaveDialog v-model:open="leaveOpen" :employee-id="id" @saved="loadTab" />
      <LetterDialog v-model:open="letterOpen" :employee-id="id" />
      <SettlementDialog v-model:open="settlementOpen" :employee-id="id" />

      <AppDialog v-model:open="contractOpen" :title="t('hr.new_contract')" size="lg">
        <p class="mb-4 text-sm text-muted">{{ t('hr.new_contract_hint') }}</p>
        <ContractFields v-model="contract" :errors="contractErrors" :allowance-types="allowanceTypes" show-start />
        <template #footer>
          <AppButton @click="contractOpen = false">{{ t('common.cancel') }}</AppButton>
          <AppButton variant="primary" :loading="busy" @click="saveContract">{{ t('common.save') }}</AppButton>
        </template>
      </AppDialog>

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
    </template>
  </div>
</template>
