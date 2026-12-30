<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Download, FileText, LogOut, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { hrApi, lifecycleApi } from '../api'
import ChecklistPanel from '../components/ChecklistPanel.vue'
import EmployeeAttendance from '../components/EmployeeAttendance.vue'
import EmployeeContracts from '../components/EmployeeContracts.vue'
import EmployeeLeave from '../components/EmployeeLeave.vue'
import EmployeeCustody from '@/modules/inventory/components/EmployeeCustody.vue'
import DataTable from '../components/DataTable.vue'
import DocumentDialog from '../components/DocumentDialog.vue'
import LetterDialog from '../components/LetterDialog.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import SettlementDialog from '../components/SettlementDialog.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Checklist, Disciplinary, Employee, EmployeeDocument } from '../types'
import { usePeople } from '../util'

const props = defineProps<{ id: string }>()

const { t, name, country } = usePeople()
const route = useRoute()
const router = useRouter()
const session = useSession()
const format = useFormat()

const employee = ref<Employee | null>(null)
const tab = ref(String(route.query.tab ?? 'overview'))
const checklists = ref<Checklist[]>([])
const penalties = ref<Disciplinary[]>([])

const documentOpen = ref(false)
const editingDocument = ref<EmployeeDocument | null>(null)
const letterOpen = ref(false)
const settlementOpen = ref(false)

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

async function load(): Promise<void> {
  employee.value = await hrApi.get(props.id)
}

async function loadTab(): Promise<void> {
  void router.replace({ query: { ...route.query, tab: tab.value } })
  if (tab.value === 'checklists') checklists.value = await lifecycleApi.employeeChecklists(props.id)
  if (tab.value === 'disciplinary') penalties.value = (await lifecycleApi.disciplinary({ employee_id: props.id })).data
}

onMounted(async () => {
  await load()
  await loadTab()
})
watch(tab, loadTab)

const documentColumns = computed<Column[]>(() => [
  { key: 'type', label: t('hr.document_type') },
  { key: 'number', label: t('hr.document_number'), class: 'hidden sm:table-cell' },
  { key: 'expires_on', label: t('hr.expires_on') },
  { key: 'actions', label: '', align: 'end' },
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

      <EmployeeContracts v-else-if="tab === 'contracts'" :employee="e" @changed="load" />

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

      <EmployeeLeave v-else-if="tab === 'leave'" :employee-id="id" />

      <EmployeeAttendance v-else-if="tab === 'attendance'" :employee-id="id" />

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
              <span class="text-xs text-muted"
                ><bdi dir="ltr">{{ p.code }}</bdi> · <bdi>{{ format.date(p.issued_on ?? p.occurred_on) }}</bdi></span
              >
            </span>
            <StatusBadge :status="p.status" />
          </li>
        </ul>
      </AppCard>

      <DocumentDialog v-model:open="documentOpen" :employee-id="id" :document="editingDocument" @saved="load" />
      <LetterDialog v-model:open="letterOpen" :employee-id="id" />
      <SettlementDialog v-model:open="settlementOpen" :employee-id="id" />
    </template>
  </div>
</template>
