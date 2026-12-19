<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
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
import { servicesApi } from '@/modules/services/api'
import type { Branch } from '@/types/api'
import { attendanceApi, hrApi, leaveApi, payrollApi } from '../api'
import DataTable from '../components/DataTable.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import SetupExtras from '../components/SetupExtras.vue'
import type { LeaveType, Named, WorkSchedule } from '../types'
import { errorMessage, thisMonth, usePeople, validationErrors } from '../util'

const { t, name, options, day } = usePeople()
const format = useFormat()
const toast = useToast()
const session = useSession()

const sections = computed(() =>
  [
    { key: 'organisation', show: true },
    { key: 'checklists', show: true },
    { key: 'leave_types', show: true },
    { key: 'schedules', show: true },
    { key: 'holidays', show: true },
    { key: 'devices', show: session.can('attendance.manage') },
    { key: 'salary_files', show: true },
    { key: 'gosi', show: true },
    { key: 'policies', show: session.can('settings.manage') },
  ].filter((s) => s.show),
)
const section = ref('organisation')
const branches = ref<Branch[]>([])
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const remove = async (action: () => Promise<void>) => {
  if (!(await ask.confirm(t('hr.confirm_delete')))) return
  try {
    await action()
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
async function save(action: () => Promise<unknown>, close: () => void): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    await action()
    close()
    await load()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

/* Departments, positions and allowance types */
type Kind = 'departments' | 'positions' | 'allowance-types'
const lists = reactive<Record<Kind, (Named & { department_id?: string | null; in_actual_wage?: boolean; in_gosi_wage?: boolean })[]>>({
  departments: [],
  positions: [],
  'allowance-types': [],
})
const itemOpen = ref(false)
const itemKind = ref<Kind>('departments')
const item = reactive({ id: '', name_en: '', name_ar: '', department_id: null as string | null, in_actual_wage: true, in_gosi_wage: false })
function editItem(kind: Kind, row?: (typeof lists)[Kind][number]): void {
  itemKind.value = kind
  Object.assign(item, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    department_id: row?.department_id ?? null,
    in_actual_wage: row?.in_actual_wage ?? true,
    in_gosi_wage: row?.in_gosi_wage ?? false,
  })
  errors.value = {}
  itemOpen.value = true
}
const saveItem = () => {
  const { id, ...values } = item
  const payload: Record<string, unknown> = { name_en: values.name_en, name_ar: values.name_ar }
  if (itemKind.value === 'positions') payload.department_id = values.department_id
  if (itemKind.value === 'allowance-types')
    Object.assign(payload, { in_actual_wage: values.in_actual_wage, in_gosi_wage: values.in_gosi_wage })
  return save(
    () => hrApi.saveItem(itemKind.value, payload, id || undefined),
    () => (itemOpen.value = false),
  )
}

/* Leave types */
const leaveTypes = ref<LeaveType[]>([])
const typeOpen = ref(false)
const leaveType = reactive({
  id: '',
  name_en: '',
  name_ar: '',
  pay: 'full',
  max_days: null as number | null,
  gender: null as string | null,
  requires_attachment: false,
  is_active: true,
})
function editType(row?: LeaveType): void {
  Object.assign(leaveType, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    pay: row?.pay ?? 'full',
    max_days: row?.max_days ?? null,
    gender: row?.gender ?? null,
    requires_attachment: row?.requires_attachment ?? false,
    is_active: row?.is_active ?? true,
  })
  typeOpen.value = true
}
const saveType = () => {
  const { id, ...values } = leaveType
  const payload = leaveTypes.value.find((x) => x.id === id)?.key
    ? { name_en: values.name_en, name_ar: values.name_ar, is_active: values.is_active, requires_attachment: values.requires_attachment }
    : values
  return save(
    () => leaveApi.saveType(payload, id || undefined),
    () => (typeOpen.value = false),
  )
}

/* Work schedules */
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const
const schedules = ref<WorkSchedule[]>([])
const standard = ref<WorkSchedule['days']>({})
const scheduleOpen = ref(false)
type DayRow = { start: string; end: string; break: number; off: boolean }
const schedule = reactive<{
  id: string
  name_en: string
  name_ar: string
  grace_minutes: number
  is_default: boolean
  days: Record<string, DayRow>
}>({
  id: '',
  name_en: '',
  name_ar: '',
  grace_minutes: 15,
  is_default: false,
  days: {},
})
function editSchedule(row?: WorkSchedule): void {
  const source = row?.days ?? standard.value
  Object.assign(schedule, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    grace_minutes: row?.grace_minutes ?? 15,
    is_default: row?.is_default ?? false,
    days: Object.fromEntries(
      DAYS.map((d) => [
        d,
        source[d]
          ? { start: source[d].start, end: source[d].end, break: source[d].break ?? 0, off: false }
          : { start: '09:00', end: '18:00', break: 60, off: true },
      ]),
    ),
  })
  errors.value = {}
  scheduleOpen.value = true
}
const saveSchedule = () => {
  const days = Object.fromEntries(
    DAYS.map((d) => [
      d,
      schedule.days[d]!.off ? null : { start: schedule.days[d]!.start, end: schedule.days[d]!.end, break: Number(schedule.days[d]!.break) },
    ]),
  )
  return save(
    () =>
      attendanceApi.saveSchedule(
        {
          name_en: schedule.name_en,
          name_ar: schedule.name_ar,
          grace_minutes: schedule.grace_minutes,
          is_default: schedule.is_default,
          days,
        },
        schedule.id || undefined,
      ),
    () => (scheduleOpen.value = false),
  )
}
const weekSummary = (days: WorkSchedule['days']) =>
  DAYS.filter((d) => days[d])
    .map((d) => t(`hr.weekdays.${d}`))
    .join('، ')

/* Holidays and Ramadan */
const year = ref(new Date().getFullYear() + (new Date().getMonth() >= 9 ? 1 : 0))
const holidays = ref<Awaited<ReturnType<typeof attendanceApi.holidays>> | null>(null)
const holidayOpen = ref(false)
const holiday = reactive({ id: '', name_en: '', name_ar: '', starts_on: '', ends_on: '' })
function editHoliday(row?: { id?: string; name_en: string; name_ar: string | null; starts_on: string; ends_on: string }): void {
  Object.assign(holiday, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    starts_on: day(row?.starts_on),
    ends_on: day(row?.ends_on),
  })
  errors.value = {}
  holidayOpen.value = true
}
const saveHoliday = () => {
  const { id, ...values } = holiday
  return save(
    () => attendanceApi.saveHoliday(values, id || undefined),
    () => (holidayOpen.value = false),
  )
}
const addSuggested = (row: { name_en: string; name_ar: string; starts_on: string; ends_on: string }) =>
  save(
    () => attendanceApi.saveHoliday(row),
    () => undefined,
  )
const saveRamadan = () => {
  const r = holidays.value?.ramadan ?? holidays.value?.suggested_ramadan
  if (!r) return
  return save(
    () => attendanceApi.saveRamadan({ starts_on: day(r.starts_on), ends_on: day(r.ends_on), daily_hours: 6 }),
    () => undefined,
  )
}
const ramadanAdded = computed(() => !!holidays.value?.ramadan)
const suggestions = computed(() =>
  (holidays.value?.suggested ?? []).filter((s) => !holidays.value?.data.some((h) => day(h.starts_on) === s.starts_on)),
)

/* Devices and branch locations */
const devices = ref<Awaited<ReturnType<typeof attendanceApi.devices>>>([])
const locations = ref<Awaited<ReturnType<typeof attendanceApi.locations>>>([])
const deviceOpen = ref(false)
const device = reactive({ id: '', name: '', serial_number: '', branch_id: '', is_active: true })
function editDevice(row?: (typeof devices.value)[number]): void {
  Object.assign(device, {
    id: row?.id ?? '',
    name: row?.name ?? '',
    serial_number: row?.serial_number ?? '',
    branch_id: row?.branch_id ?? branches.value[0]?.id ?? '',
    is_active: row?.is_active ?? true,
  })
  errors.value = {}
  deviceOpen.value = true
}
const saveDevice = () => {
  const { id, ...values } = device
  return save(
    () => attendanceApi.saveDevice(values, id || undefined),
    () => (deviceOpen.value = false),
  )
}
async function saveLocation(row: (typeof locations.value)[number]): Promise<void> {
  try {
    await attendanceApi.saveLocation(row.id, {
      latitude: row.latitude || null,
      longitude: row.longitude || null,
      attendance_radius: Number(row.attendance_radius),
    })
    toast.success(t('hr.saved'))
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
function useHere(row: (typeof locations.value)[number]): void {
  navigator.geolocation?.getCurrentPosition((pos) => {
    row.latitude = pos.coords.latitude.toFixed(6)
    row.longitude = pos.coords.longitude.toFixed(6)
  })
}
const pushUrl = computed(() => `${window.location.origin}/iclock/cdata`)

/* Salary file layouts and GOSI */
const layouts = ref<Awaited<ReturnType<typeof payrollApi.layouts>> | null>(null)
const layoutOpen = ref(false)
const layout = reactive({
  id: '',
  name: '',
  delimiter: ',',
  with_header: true,
  bank_only: true,
  columns: [] as { field: string; header: string }[],
})
function editLayout(row?: NonNullable<typeof layouts.value>['data'][number]): void {
  Object.assign(layout, {
    id: row?.id ?? '',
    name: row?.name ?? '',
    delimiter: row?.delimiter ?? ',',
    with_header: row?.with_header ?? true,
    bank_only: row?.bank_only ?? true,
    columns: (
      row?.columns ?? [
        { field: 'iban', header: 'IBAN' },
        { field: 'net', header: 'Amount' },
      ]
    ).map((c) => ({ ...c })),
  })
  errors.value = {}
  layoutOpen.value = true
}
const saveLayout = () => {
  const { id, ...values } = layout
  return save(
    () => payrollApi.saveLayout(values, id || undefined),
    () => (layoutOpen.value = false),
  )
}
const gosiMonth = ref(thisMonth())
const gosi = ref<Awaited<ReturnType<typeof payrollApi.gosiRates>> | null>(null)

async function load(): Promise<void> {
  switch (section.value) {
    case 'organisation':
      ;[lists.departments, lists.positions, lists['allowance-types']] = await Promise.all([
        hrApi.list('departments'),
        hrApi.list('positions'),
        hrApi.list('allowance-types'),
      ])
      break
    case 'leave_types':
      leaveTypes.value = await leaveApi.types()
      break
    case 'schedules': {
      const result = await attendanceApi.schedules()
      schedules.value = result.data
      standard.value = result.standard
      break
    }
    case 'holidays':
      holidays.value = await attendanceApi.holidays(year.value)
      break
    case 'devices':
      ;[devices.value, locations.value] = await Promise.all([attendanceApi.devices(), attendanceApi.locations()])
      break
    case 'salary_files':
      layouts.value = await payrollApi.layouts()
      break
    case 'gosi':
      gosi.value = await payrollApi.gosiRates(gosiMonth.value)
      break
  }
}
onMounted(async () => {
  branches.value = await servicesApi.branches()
  await load()
})
watch([section, year, gosiMonth], load)

const nameColumns = computed<Column[]>(() => [
  { key: 'name', label: t('hr.name') },
  { key: 'actions', label: '', align: 'end' },
])
const typeColumns = computed<Column[]>(() => [
  { key: 'name', label: t('hr.leave_type') },
  { key: 'pay', label: t('hr.pay') },
  { key: 'max_days', label: t('hr.max'), align: 'end' },
  { key: 'actions', label: '', align: 'end' },
])
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.setup')" :subtitle="t('hr.setup_hint')" />
    <PeopleTabs />
    <div class="mb-5 flex flex-wrap gap-2">
      <button
        v-for="s in sections"
        :key="s.key"
        type="button"
        class="rounded-full px-4 py-1.5 text-sm"
        :class="section === s.key ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-surface-muted'"
        @click="section = s.key"
      >
        {{ t(`hr.setup.${s.key}`) }}
      </button>
    </div>

    <div v-if="section === 'organisation'" class="grid gap-5 lg:grid-cols-3">
      <AppCard
        v-for="kind in ['departments', 'positions', 'allowance-types'] as const"
        :key="kind"
        :title="t(`hr.setup.${kind}`)"
        :padded="false"
      >
        <template #actions
          ><AppButton size="sm" :icon="Plus" @click="editItem(kind)">{{ t('hr.add') }}</AppButton></template
        >
        <DataTable :rows="lists[kind]" :columns="nameColumns" :empty-text="t('hr.none_yet')">
          <template #cell-name="{ row }">
            {{ name(row) }}
            <span v-if="kind === 'positions' && row.department_id" class="block text-xs text-muted">{{
              name(lists.departments.find((d) => d.id === row.department_id))
            }}</span>
            <span v-if="kind === 'allowance-types'" class="block text-xs text-muted">
              {{ row.in_actual_wage ? t('hr.in_actual_wage') : t('hr.not_in_actual_wage')
              }}<template v-if="row.in_gosi_wage"> · {{ t('hr.in_gosi_wage') }}</template>
            </span>
          </template>
          <template #cell-actions="{ row }">
            <span class="inline-flex gap-1">
              <AppButton size="sm" variant="ghost" @click="editItem(kind, row)">{{ t('common.edit') }}</AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="remove(() => hrApi.removeItem(kind, row.id))"
              />
            </span>
          </template>
        </DataTable>
      </AppCard>
    </div>

    <AppCard v-else-if="section === 'leave_types'" :title="t('hr.setup.leave_types')" :padded="false">
      <template #actions
        ><AppButton v-if="session.can('leave.manage')" size="sm" :icon="Plus" @click="editType()">{{ t('hr.add') }}</AppButton></template
      >
      <p class="border-b border-line px-5 py-3 text-sm text-muted">{{ t('hr.leave_types_hint') }}</p>
      <DataTable :rows="leaveTypes" :columns="typeColumns">
        <template #cell-name="{ row }">
          <span :class="row.is_active === false ? 'text-muted line-through' : ''">{{ name(row) }}</span>
          <span v-if="row.key" class="ms-2 text-xs text-muted">{{ t('hr.statutory') }}</span>
        </template>
        <template #cell-pay="{ row }">{{ t(`hr.leave_pay.${row.pay}`) }}</template>
        <template #cell-max_days="{ row }">{{ row.max_days ?? '—' }}</template>
        <template #cell-actions="{ row }"
          ><AppButton v-if="session.can('leave.manage')" size="sm" variant="ghost" @click="editType(row)">{{
            t('common.edit')
          }}</AppButton></template
        >
      </DataTable>
    </AppCard>

    <AppCard v-else-if="section === 'schedules'" :title="t('hr.setup.schedules')" :padded="false">
      <template #actions
        ><AppButton v-if="session.can('attendance.manage')" size="sm" :icon="Plus" @click="editSchedule()">{{
          t('hr.add')
        }}</AppButton></template
      >
      <p class="border-b border-line px-5 py-3 text-sm text-muted">{{ t('hr.schedules_hint') }}</p>
      <ul class="divide-y divide-line">
        <li v-for="row in schedules" :key="row.id" class="flex items-center justify-between gap-3 px-5 py-3 text-sm">
          <span>
            <span class="font-medium text-ink">{{ name(row) }}</span>
            <span v-if="row.is_default" class="ms-2 rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">{{ t('hr.default') }}</span>
            <span class="block text-xs text-muted">{{ weekSummary(row.days) }} · {{ t('hr.grace_n', { n: row.grace_minutes }) }}</span>
          </span>
          <span v-if="session.can('attendance.manage')" class="inline-flex gap-1">
            <AppButton size="sm" variant="ghost" @click="editSchedule(row)">{{ t('common.edit') }}</AppButton>
            <AppButton
              v-if="!row.is_default"
              size="sm"
              variant="ghost"
              :icon="Trash2"
              :aria-label="t('common.delete')"
              @click="remove(() => attendanceApi.removeSchedule(row.id))"
            />
          </span>
        </li>
      </ul>
    </AppCard>

    <div v-else-if="section === 'holidays'" class="grid gap-5 lg:grid-cols-3">
      <AppCard class="lg:col-span-2" :title="t('hr.holidays_in', { year })" :padded="false">
        <template #actions>
          <AppInput v-model.number="year" type="number" class="w-24" :aria-label="t('hr.year')" />
          <AppButton v-if="session.can('attendance.manage')" size="sm" :icon="Plus" @click="editHoliday()">{{ t('hr.add') }}</AppButton>
        </template>
        <ul class="divide-y divide-line">
          <li v-for="row in holidays?.data ?? []" :key="row.id" class="flex items-center justify-between px-5 py-3 text-sm">
            <span
              ><span class="font-medium">{{ name(row) }}</span
              ><span class="block text-xs text-muted"
                >{{ format.date(row.starts_on) }} → {{ format.date(row.ends_on) }} · {{ format.hijri(row.starts_on) }}</span
              ></span
            >
            <span v-if="session.can('attendance.manage')" class="inline-flex gap-1">
              <AppButton size="sm" variant="ghost" @click="editHoliday(row)">{{ t('common.edit') }}</AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="remove(() => attendanceApi.removeHoliday(row.id))"
              />
            </span>
          </li>
          <li v-if="!holidays?.data.length" class="px-5 py-4 text-sm text-muted">{{ t('hr.no_holidays') }}</li>
        </ul>
      </AppCard>
      <AppCard :title="t('hr.suggested')">
        <p class="mb-3 text-xs text-muted">{{ t('hr.suggested_hint') }}</p>
        <ul class="space-y-2 text-sm">
          <li v-for="s in suggestions" :key="s.starts_on" class="flex items-center justify-between gap-2">
            <span
              >{{ name(s)
              }}<span class="block text-xs text-muted">{{ format.date(s.starts_on) }} → {{ format.date(s.ends_on) }}</span></span
            >
            <AppButton v-if="session.can('attendance.manage')" size="sm" @click="addSuggested(s)">{{ t('hr.add') }}</AppButton>
          </li>
        </ul>
        <div class="mt-5 border-t border-line pt-4 text-sm">
          <p class="font-medium">{{ t('hr.ramadan_hours_title') }}</p>
          <p v-if="holidays?.ramadan" class="text-muted">
            {{ format.date(holidays.ramadan.starts_on) }} → {{ format.date(holidays.ramadan.ends_on) }} ·
            {{ t('hr.hours_per_day', { n: holidays.ramadan.daily_hours }) }}
          </p>
          <p v-else-if="holidays?.suggested_ramadan" class="text-muted">
            {{ format.date(holidays.suggested_ramadan.starts_on) }} → {{ format.date(holidays.suggested_ramadan.ends_on) }}
          </p>
          <p class="mt-1 text-xs text-muted">{{ t('hr.ramadan_hint') }}</p>
          <AppButton
            v-if="!ramadanAdded && holidays?.suggested_ramadan && session.can('attendance.manage')"
            class="mt-2"
            size="sm"
            @click="saveRamadan"
            >{{ t('hr.set_ramadan') }}</AppButton
          >
        </div>
      </AppCard>
    </div>

    <div v-else-if="section === 'devices'" class="grid gap-5 lg:grid-cols-2">
      <AppCard :title="t('hr.setup.devices')" :padded="false">
        <template #actions
          ><AppButton size="sm" :icon="Plus" @click="editDevice()">{{ t('hr.add') }}</AppButton></template
        >
        <p class="border-b border-line px-5 py-3 text-xs text-muted">
          {{ t('hr.devices_hint') }} <code dir="ltr" class="rounded bg-surface-muted px-1">{{ pushUrl }}</code>
        </p>
        <ul class="divide-y divide-line">
          <li v-for="row in devices" :key="row.id" class="flex items-center justify-between px-5 py-3 text-sm">
            <span>
              <span class="font-medium">{{ row.name }}</span> <span class="font-mono text-xs text-muted">{{ row.serial_number }}</span>
              <span class="block text-xs text-muted"
                >{{ name(row.branch) }} ·
                {{ row.last_seen_at ? t('hr.last_seen', { date: format.date(row.last_seen_at) }) : t('hr.never_seen') }}</span
              >
            </span>
            <span class="inline-flex gap-1">
              <AppButton size="sm" variant="ghost" @click="editDevice(row)">{{ t('common.edit') }}</AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="remove(() => attendanceApi.removeDevice(row.id))"
              />
            </span>
          </li>
          <li v-if="!devices.length" class="px-5 py-4 text-sm text-muted">{{ t('hr.no_devices') }}</li>
        </ul>
      </AppCard>
      <AppCard :title="t('hr.branch_locations')">
        <p class="mb-4 text-xs text-muted">{{ t('hr.locations_hint') }}</p>
        <div
          v-for="row in locations"
          :key="row.id"
          class="mb-4 grid grid-cols-2 gap-3 border-b border-line pb-4 last:border-0 sm:grid-cols-4"
        >
          <p class="col-span-2 font-medium sm:col-span-4">{{ name(row) }}</p>
          <AppInput v-model="row.latitude" :label="t('hr.latitude')" dir="ltr" />
          <AppInput v-model="row.longitude" :label="t('hr.longitude')" dir="ltr" />
          <AppInput v-model="row.attendance_radius" type="number" min="20" :label="t('hr.radius_m')" />
          <div class="flex items-end gap-1">
            <AppButton size="sm" variant="ghost" @click="useHere(row)">{{ t('hr.use_here') }}</AppButton>
            <AppButton size="sm" @click="saveLocation(row)">{{ t('common.save') }}</AppButton>
          </div>
        </div>
      </AppCard>
    </div>

    <AppCard v-else-if="section === 'salary_files'" :title="t('hr.setup.salary_files')" :padded="false">
      <template #actions
        ><AppButton v-if="session.can('payroll.manage')" size="sm" :icon="Plus" @click="editLayout()">{{
          t('hr.add')
        }}</AppButton></template
      >
      <p class="border-b border-line px-5 py-3 text-sm text-muted">{{ t('hr.salary_files_hint') }}</p>
      <ul class="divide-y divide-line">
        <li v-for="row in layouts?.data ?? []" :key="row.id" class="flex items-center justify-between gap-3 px-5 py-3 text-sm">
          <span class="min-w-0">
            <span class="font-medium">{{ row.name }}</span>
            <span class="block truncate text-xs text-muted" dir="ltr">{{
              row.columns.map((c) => c.header).join(row.delimiter === '\\t' ? ' ⇥ ' : ` ${row.delimiter} `)
            }}</span>
          </span>
          <span v-if="session.can('payroll.manage')" class="inline-flex gap-1">
            <AppButton size="sm" variant="ghost" @click="editLayout(row)">{{ t('common.edit') }}</AppButton>
            <AppButton
              size="sm"
              variant="ghost"
              :icon="Trash2"
              :aria-label="t('common.delete')"
              @click="remove(() => payrollApi.removeLayout(row.id))"
            />
          </span>
        </li>
      </ul>
    </AppCard>

    <AppCard v-else-if="section === 'gosi'" :title="t('hr.setup.gosi')">
      <template #actions><AppInput v-model="gosiMonth" type="month" class="w-44" :aria-label="t('hr.month')" /></template>
      <table v-if="gosi" class="w-full text-sm">
        <thead>
          <tr class="border-b border-line text-xs text-muted">
            <th class="py-2 text-start">{{ t('hr.gosi_scheme') }}</th>
            <th class="text-end">{{ t('hr.employee_share') }}</th>
            <th class="text-end">{{ t('hr.employer_share') }}</th>
            <th class="hidden text-end sm:table-cell">{{ t('hr.breakdown') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(rate, scheme) in gosi.schemes" :key="scheme" class="border-b border-line">
            <td class="py-2">{{ t(`hr.gosi_schemes.${scheme}`) }}</td>
            <td class="text-end tabular-nums">{{ rate.employee }}%</td>
            <td class="text-end tabular-nums">{{ rate.employer }}%</td>
            <td class="hidden text-end text-xs text-muted sm:table-cell">
              {{
                Object.entries(rate.breakdown)
                  .map(([k, v]) => `${t(`hr.gosi_parts.${k}`)} ${v}%`)
                  .join(' · ')
              }}
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="gosi" class="mt-4 text-xs text-muted">
        {{ t('hr.gosi_hint', { min: format.money(gosi.wage_min), max: format.money(gosi.wage_max) }) }}
      </p>
    </AppCard>

    <SetupExtras v-if="['checklists', 'policies'].includes(section)" :section="section" />

    <AppDialog v-model:open="itemOpen" :title="t(`hr.setup.${itemKind}`)">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="item.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="item.name_ar" :label="t('hr.name_ar')" dir="rtl" :error="errors.name_ar" />
        <AppSelect
          v-if="itemKind === 'positions'"
          v-model="item.department_id"
          class="sm:col-span-2"
          :label="t('hr.department')"
          :options="lists.departments.map((d) => ({ value: d.id as string | null, label: name(d) }))"
          placeholder="—"
        />
        <template v-if="itemKind === 'allowance-types'">
          <AppCheckbox
            v-model="item.in_actual_wage"
            class="sm:col-span-2"
            :label="t('hr.in_actual_wage')"
            :description="t('hr.in_actual_wage_hint')"
          />
          <AppCheckbox
            v-model="item.in_gosi_wage"
            class="sm:col-span-2"
            :label="t('hr.in_gosi_wage')"
            :description="t('hr.in_gosi_wage_hint')"
          />
        </template>
      </div>
      <template #footer>
        <AppButton @click="itemOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveItem">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="typeOpen" :title="t('hr.leave_type')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="leaveType.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="leaveType.name_ar" :label="t('hr.name_ar')" dir="rtl" />
        <template v-if="!leaveTypes.find((x) => x.id === leaveType.id)?.key">
          <AppSelect v-model="leaveType.pay" :label="t('hr.pay')" :options="options('hr.leave_pay', ['full', 'unpaid'])" />
          <AppInput v-model="leaveType.max_days" type="number" min="1" :label="t('hr.max_days_label')" />
          <AppSelect
            v-model="leaveType.gender"
            :label="t('hr.gender')"
            :options="options('hr.genders', ['female', 'male'])"
            :placeholder="t('hr.any')"
          />
        </template>
        <AppCheckbox v-model="leaveType.requires_attachment" class="sm:col-span-2" :label="t('hr.requires_attachment')" />
        <AppCheckbox v-model="leaveType.is_active" class="sm:col-span-2" :label="t('common.active')" />
      </div>
      <template #footer>
        <AppButton @click="typeOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveType">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="scheduleOpen" :title="t('hr.work_schedule')" size="lg">
      <div class="grid gap-4 sm:grid-cols-3">
        <AppInput v-model="schedule.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="schedule.name_ar" :label="t('hr.name_ar')" dir="rtl" />
        <AppInput v-model.number="schedule.grace_minutes" type="number" min="0" max="120" :label="t('hr.grace_minutes')" />
      </div>
      <table class="mt-4 w-full text-sm">
        <thead>
          <tr class="text-xs text-muted">
            <th class="py-1 text-start">{{ t('hr.day') }}</th>
            <th>{{ t('hr.start') }}</th>
            <th>{{ t('hr.end') }}</th>
            <th>{{ t('hr.break_minutes') }}</th>
            <th>{{ t('hr.day_off') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in DAYS" :key="d">
            <td class="py-1">{{ t(`hr.weekdays.${d}`) }}</td>
            <td>
              <input
                v-model="schedule.days[d]!.start"
                type="time"
                :disabled="schedule.days[d]!.off"
                class="h-9 rounded-lg border border-line px-2"
              />
            </td>
            <td>
              <input
                v-model="schedule.days[d]!.end"
                type="time"
                :disabled="schedule.days[d]!.off"
                class="h-9 rounded-lg border border-line px-2"
              />
            </td>
            <td>
              <input
                v-model.number="schedule.days[d]!.break"
                type="number"
                min="0"
                :disabled="schedule.days[d]!.off"
                class="h-9 w-20 rounded-lg border border-line px-2"
              />
            </td>
            <td class="text-center"><input v-model="schedule.days[d]!.off" type="checkbox" class="size-4 accent-primary" /></td>
          </tr>
        </tbody>
      </table>
      <p v-if="errors.days" class="mt-2 text-xs text-danger">{{ errors.days }}</p>
      <div class="mt-4"><AppCheckbox v-model="schedule.is_default" :label="t('hr.default_schedule')" /></div>
      <p class="mt-3 text-xs text-muted">{{ t('hr.schedule_law') }}</p>
      <template #footer>
        <AppButton @click="scheduleOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveSchedule">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="holidayOpen" :title="t('hr.holiday')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="holiday.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="holiday.name_ar" :label="t('hr.name_ar')" dir="rtl" />
        <AppInput v-model="holiday.starts_on" type="date" :label="t('hr.from')" :error="errors.starts_on" required />
        <AppInput v-model="holiday.ends_on" type="date" :label="t('hr.to')" :error="errors.ends_on" required />
      </div>
      <template #footer>
        <AppButton @click="holidayOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveHoliday">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="deviceOpen" :title="t('hr.device')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="device.name" :label="t('hr.name')" :error="errors.name" required />
        <AppInput
          v-model="device.serial_number"
          :label="t('hr.serial_number')"
          :hint="t('hr.serial_hint')"
          :error="errors.serial_number"
          dir="ltr"
          required
        />
        <AppSelect v-model="device.branch_id" :label="t('hr.branch')" :options="branches.map((b) => ({ value: b.id, label: name(b) }))" />
        <div class="pt-6"><AppCheckbox v-model="device.is_active" :label="t('common.active')" /></div>
      </div>
      <template #footer>
        <AppButton @click="deviceOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveDevice">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="layoutOpen" :title="t('hr.salary_file')" size="lg">
      <div class="grid gap-4 sm:grid-cols-3">
        <AppInput v-model="layout.name" :label="t('hr.name')" :error="errors.name" required />
        <AppSelect
          v-model="layout.delimiter"
          :label="t('hr.delimiter')"
          :options="[
            { value: ',', label: ', (comma)' },
            { value: ';', label: '; (semicolon)' },
            { value: '|', label: '| (pipe)' },
            { value: '\\t', label: 'Tab' },
          ]"
        />
        <div class="flex flex-col gap-2 pt-6">
          <AppCheckbox v-model="layout.with_header" :label="t('hr.with_header')" />
          <AppCheckbox v-model="layout.bank_only" :label="t('hr.bank_only')" />
        </div>
      </div>
      <div v-for="(column, index) in layout.columns" :key="index" class="mt-3 flex items-end gap-3">
        <AppSelect
          v-model="column.field"
          class="flex-1"
          :label="index === 0 ? t('hr.field') : undefined"
          :options="(layouts?.fields ?? []).map((f) => ({ value: f, label: t(`hr.file_fields.${f}`) }))"
        />
        <AppInput v-model="column.header" class="flex-1" :label="index === 0 ? t('hr.column_header') : undefined" dir="ltr" />
        <AppButton variant="ghost" :icon="Trash2" :aria-label="t('common.delete')" @click="layout.columns.splice(index, 1)" />
      </div>
      <AppButton class="mt-3" size="sm" :icon="Plus" @click="layout.columns.push({ field: 'net', header: 'Amount' })">{{
        t('hr.add_column')
      }}</AppButton>
      <p v-if="errors.columns" class="mt-2 text-xs text-danger">{{ errors.columns }}</p>
      <template #footer>
        <AppButton @click="layoutOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveLayout">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
