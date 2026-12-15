<script setup lang="ts">
import { Check, Clock, RefreshCw, Upload, X } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { servicesApi } from '@/modules/services/api'
import type { Branch } from '@/types/api'
import { attendanceApi } from '../api'
import DataTable from '../components/DataTable.vue'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { AttendanceDay } from '../types'
import { errorMessage, thisMonth, today, usePeople } from '../util'

const { t, name, time, minutes, options } = usePeople()
const format = useFormat()
const toast = useToast()
const session = useSession()
const canManage = computed(() => session.can('attendance.manage'))

const view = ref<'summary' | 'days'>('days')
const branches = ref<Branch[]>([])
const branchId = ref<string | null>(null)
const month = ref(thisMonth())
const summary = ref<Awaited<ReturnType<typeof attendanceApi.summary>>>([])
const days = ref<AttendanceDay[]>([])
const loading = ref(false)
const selected = ref<string[]>([])
const filters = reactive({
  from: new Date(Date.parse(today()) - 6 * 86400000).toISOString().slice(0, 10),
  to: today(),
  status: null as string | null,
  employee_id: null as string | null,
})

const punchOpen = ref(false)
const punch = reactive({ employee_id: null as string | null, at: `${today()}T09:00`, note: '' })
const importOpen = ref(false)
const importFile = ref<File | null>(null)
const importResult = ref<Awaited<ReturnType<typeof attendanceApi.import>> | null>(null)
const busy = ref(false)

const summaryColumns = computed<Column[]>(() => [
  { key: 'employee', label: t('hr.employee') },
  { key: 'present', label: t('hr.day_status.present'), align: 'end' },
  { key: 'absent', label: t('hr.day_status.absent'), align: 'end' },
  { key: 'incomplete', label: t('hr.day_status.incomplete'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'leave', label: t('hr.day_status.leave'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'late_minutes', label: t('hr.late'), align: 'end', class: 'hidden lg:table-cell' },
  { key: 'overtime_minutes', label: t('hr.overtime'), align: 'end' },
  { key: 'approved_overtime', label: t('hr.approved_overtime'), align: 'end', class: 'hidden lg:table-cell' },
])
const dayColumns = computed<Column[]>(() => [
  ...(canManage.value ? [{ key: 'select', label: '', class: 'w-8' }] : []),
  { key: 'employee', label: t('hr.employee') },
  { key: 'date', label: t('hr.date') },
  { key: 'status', label: t('common.status') },
  { key: 'first_in', label: t('hr.in_out') },
  { key: 'late_minutes', label: t('hr.late'), class: 'hidden md:table-cell' },
  { key: 'overtime_minutes', label: t('hr.overtime') },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  loading.value = true
  selected.value = []
  try {
    if (view.value === 'summary') summary.value = await attendanceApi.summary(month.value, branchId.value ?? undefined)
    else days.value = await attendanceApi.days({ ...filters, branch_id: branchId.value || undefined })
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  branches.value = await servicesApi.branches()
  await load()
})
watch([view, branchId, month], load)

async function act(action: () => Promise<unknown>): Promise<void> {
  try {
    await action()
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

const overtimeDays = computed(() => days.value.filter((d) => d.overtime_minutes > 0))
const approveSelected = (approve: boolean) => act(() => attendanceApi.approveOvertime(selected.value, approve))
const toggleExcused = (day: AttendanceDay) => act(() => attendanceApi.updateDay(day.id, { excused: !day.excused }))

async function addPunch(): Promise<void> {
  if (!punch.employee_id) return
  busy.value = true
  await act(() => attendanceApi.addPunch(punch.employee_id!, punch.at.replace('T', ' '), punch.note))
  busy.value = false
  punchOpen.value = false
}

async function runImport(): Promise<void> {
  if (!importFile.value) return
  busy.value = true
  try {
    importResult.value = await attendanceApi.import(importFile.value)
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function recalculate(): Promise<void> {
  busy.value = true
  try {
    const n = await attendanceApi.recalculate(filters.from, filters.to)
    toast.success(t('hr.recalculated', { n }))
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
    <PageHeader :title="t('hr.tabs.attendance')" :subtitle="t('hr.attendance_hint')">
      <template #actions>
        <template v-if="canManage">
          <AppButton :icon="Upload" @click="((importResult = null), (importOpen = true))">{{ t('hr.import') }}</AppButton>
          <AppButton :icon="Clock" @click="punchOpen = true">{{ t('hr.add_punch') }}</AppButton>
        </template>
      </template>
    </PageHeader>
    <PeopleTabs />

    <AppCard :padded="false">
      <div class="flex flex-wrap items-end gap-3 border-b border-line p-4">
        <div class="flex rounded-lg border border-line p-0.5 text-sm">
          <button
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="view === 'days' ? 'bg-ink text-white' : 'text-ink-soft'"
            @click="view = 'days'"
          >
            {{ t('hr.daily_review') }}
          </button>
          <button
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="view === 'summary' ? 'bg-ink text-white' : 'text-ink-soft'"
            @click="view = 'summary'"
          >
            {{ t('hr.month_summary') }}
          </button>
        </div>
        <AppSelect
          v-model="branchId"
          class="w-44"
          :label="t('hr.branch')"
          :options="branches.map((b) => ({ value: b.id as string | null, label: name(b) }))"
          :placeholder="t('hr.all_branches')"
        />
        <AppInput v-if="view === 'summary'" v-model="month" type="month" class="w-44" :label="t('hr.month')" />
        <template v-else>
          <AppInput v-model="filters.from" type="date" class="w-40" :label="t('hr.from')" />
          <AppInput v-model="filters.to" type="date" class="w-40" :label="t('hr.to')" />
          <AppSelect
            v-model="filters.status"
            class="w-44"
            :label="t('common.status')"
            :options="options('hr.day_filters', ['absent', 'incomplete', 'late', 'overtime', 'present', 'leave'])"
            :placeholder="t('hr.all')"
          />
          <EmployeeSelect v-model="filters.employee_id" class="w-56" :label="t('hr.employee')" :placeholder="t('hr.everyone')" />
          <AppButton @click="load">{{ t('hr.apply') }}</AppButton>
          <AppButton
            v-if="canManage"
            variant="ghost"
            :icon="RefreshCw"
            :loading="busy"
            :title="t('hr.recalculate_hint')"
            @click="recalculate"
            >{{ t('hr.recalculate') }}</AppButton
          >
        </template>
      </div>

      <div
        v-if="view === 'days' && canManage && overtimeDays.length"
        class="flex flex-wrap items-center gap-2 border-b border-line bg-surface-muted/50 px-4 py-2 text-sm"
      >
        <span class="text-muted">{{ t('hr.selected', { n: selected.length }) }}</span>
        <AppButton size="sm" variant="ghost" @click="selected = overtimeDays.map((d) => d.id)">{{ t('hr.select_overtime') }}</AppButton>
        <AppButton size="sm" :icon="Check" :disabled="!selected.length" @click="approveSelected(true)">{{
          t('hr.approve_overtime')
        }}</AppButton>
        <AppButton size="sm" variant="ghost" :icon="X" :disabled="!selected.length" @click="approveSelected(false)">{{
          t('hr.clear_overtime')
        }}</AppButton>
      </div>

      <DataTable
        v-if="view === 'summary'"
        :rows="summary.map((r) => ({ ...r, id: r.employee.id }))"
        :columns="summaryColumns"
        :loading="loading"
        :empty-text="t('hr.no_attendance')"
      >
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-late_minutes="{ row }">{{ minutes(row.late_minutes) }}</template>
        <template #cell-overtime_minutes="{ row }">{{ minutes(row.overtime_minutes) }}</template>
        <template #cell-approved_overtime="{ row }">{{ minutes(row.approved_overtime) }}</template>
      </DataTable>

      <DataTable v-else :rows="days" :columns="dayColumns" :loading="loading" :empty-text="t('hr.no_attendance')">
        <template #cell-select="{ row }">
          <input
            v-if="row.overtime_minutes > 0"
            v-model="selected"
            type="checkbox"
            :value="row.id"
            class="size-4 accent-primary"
            :aria-label="t('hr.select')"
          />
        </template>
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-date="{ row }">
          {{ format.date(row.date) }}
          <span v-if="row.is_ramadan" class="ms-1 text-xs text-info">{{ t('hr.ramadan') }}</span>
        </template>
        <template #cell-status="{ row }">
          <StatusBadge :status="row.status" prefix="hr.day_status" />
          <span v-if="row.excused" class="ms-1 text-xs text-muted">{{ t('hr.excused') }}</span>
        </template>
        <template #cell-first_in="{ row }"
          ><span dir="ltr" class="tabular-nums">{{ time(row.first_in) }} – {{ time(row.last_out) }}</span></template
        >
        <template #cell-late_minutes="{ row }"
          ><span :class="row.late_minutes ? 'text-warning' : ''">{{ minutes(row.late_minutes) }}</span></template
        >
        <template #cell-overtime_minutes="{ row }">
          {{ minutes(row.overtime_minutes) }}
          <span v-if="row.approved_overtime" class="block text-xs text-success">{{
            t('hr.approved_n', { n: minutes(row.approved_overtime) })
          }}</span>
        </template>
        <template #cell-actions="{ row }">
          <AppButton
            v-if="canManage && (row.status === 'absent' || row.late_minutes || row.status === 'incomplete')"
            size="sm"
            variant="ghost"
            @click="toggleExcused(row)"
          >
            {{ row.excused ? t('hr.unexcuse') : t('hr.excuse') }}
          </AppButton>
        </template>
      </DataTable>
    </AppCard>

    <AppDialog v-model:open="punchOpen" :title="t('hr.add_punch')">
      <div class="grid gap-4">
        <EmployeeSelect v-model="punch.employee_id" :label="t('hr.employee')" required />
        <AppInput v-model="punch.at" type="datetime-local" :label="t('hr.time')" />
        <AppInput v-model="punch.note" :label="t('hr.reason')" :hint="t('hr.punch_hint')" required />
      </div>
      <template #footer>
        <AppButton @click="punchOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" :disabled="!punch.employee_id || !punch.note" @click="addPunch">{{
          t('common.save')
        }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="importOpen" :title="t('hr.import_attendance')">
      <p class="mb-4 text-sm text-muted">{{ t('hr.import_hint') }}</p>
      <AppField :label="t('hr.file')">
        <input
          type="file"
          accept=".xlsx,.csv,.txt,.dat"
          class="block w-full text-sm"
          @change="importFile = ($event.target as HTMLInputElement).files?.[0] ?? null"
        />
      </AppField>
      <div v-if="importResult" class="mt-4 rounded-lg bg-surface-muted p-3 text-sm">
        <p>{{ t('hr.import_result', { imported: importResult.imported, duplicates: importResult.duplicates }) }}</p>
        <ul v-if="importResult.errors.length" class="mt-2 max-h-40 list-disc overflow-y-auto ps-5 text-xs text-danger">
          <li v-for="e in importResult.errors" :key="e.row">{{ t('hr.row_n', { n: e.row }) }}: {{ e.message }}</li>
        </ul>
      </div>
      <template #footer>
        <AppButton @click="importOpen = false">{{ t('common.close') }}</AppButton>
        <AppButton variant="primary" :loading="busy" :disabled="!importFile" @click="runImport">{{ t('hr.import') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
