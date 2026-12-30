<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { servicesApi } from '@/modules/services/api'
import { staffApi } from '@/modules/staff/api'
import type { Branch, UserSummary } from '@/types/api'
import { hrApi } from '../api'
import ContractFields, { type ContractInput } from '../components/ContractFields.vue'
import EmployeeSelect from '../components/EmployeeSelect.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import type { Named } from '../types'
import { errorMessage, NATIONALITIES, today, usePeople, validationErrors } from '../util'

const props = defineProps<{ id?: string }>()

const { t, name, country, options } = usePeople()
const router = useRouter()
const toast = useToast()
const session = useSession()

const loading = ref(true)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const branches = ref<Branch[]>([])
const departments = ref<Named[]>([])
const positions = ref<(Named & { department_id: string | null })[]>([])
const allowanceTypes = ref<Named[]>([])
const users = ref<UserSummary[]>([])
const staff = ref<Named[]>([])

const form = reactive({
  name_en: '',
  name_ar: '',
  gender: 'female',
  birth_date: null as string | null,
  marital_status: null as string | null,
  nationality: 'SA',
  id_type: 'national_id',
  id_number: '',
  mobile: '',
  email: '',
  address: '',
  emergency_name: '',
  emergency_phone: '',
  branch_id: '',
  department_id: null as string | null,
  position_id: null as string | null,
  manager_id: null as string | null,
  hired_on: today(),
  status: 'probation',
  employment_type: 'full_time',
  payment_method: 'bank',
  bank_name: '',
  iban: '',
  gosi_number: '',
  gosi_registered_on: null as string | null,
  ramadan_hours: true,
  notes: '',
  user_id: null as string | null,
  staff_member_id: null as string | null,
})

const contract = ref<ContractInput>({
  type: 'indefinite',
  starts_on: today(),
  ends_on: null,
  probation_days: 90,
  annual_leave_days: 21,
  weekly_days: 6,
  daily_hours: 8,
  basic_salary: '',
  housing_allowance: 0,
  housing_in_kind: false,
  transport_allowance: 0,
  qiwa_number: null,
  allowances: [],
})

const isSaudi = computed(() => form.nationality === 'SA')
const nationalities = computed(() => NATIONALITIES.map((code) => ({ value: code, label: country(code) })))
const positionOptions = computed(() =>
  positions.value
    .filter((p) => !form.department_id || !p.department_id || p.department_id === form.department_id)
    .map((p) => ({ value: p.id, label: name(p) })),
)

onMounted(async () => {
  const [branchList, departmentList, positionList, allowanceList] = await Promise.all([
    servicesApi.branches(),
    hrApi.list('departments'),
    hrApi.list<Named & { department_id: string | null }>('positions'),
    hrApi.list('allowance-types'),
  ])
  branches.value = branchList
  departments.value = departmentList
  positions.value = positionList
  allowanceTypes.value = allowanceList
  form.branch_id = branchList[0]?.id ?? ''
  if (session.can('users.view')) users.value = await staffApi.users()
  if (session.can('staff.view')) staff.value = (await http.get<{ data: Named[] }>('/staff', { params: { per_page: 200 } })).data.data

  if (props.id) {
    const employee = await hrApi.get(props.id)
    // The linked login is offered even when it is not among the users listed.
    const linked = (employee as unknown as { user?: UserSummary | null }).user
    if (linked && !users.value.some((u) => u.id === linked.id)) users.value = [linked, ...users.value]
    for (const key of Object.keys(form) as (keyof typeof form)[]) {
      const value = (employee as unknown as Record<string, unknown>)[key]
      if (value !== undefined) (form as Record<string, unknown>)[key] = value ?? (typeof form[key] === 'string' ? '' : null)
    }
  }
  loading.value = false
})

function onNationality(): void {
  form.id_type = isSaudi.value ? 'national_id' : ['AE', 'BH', 'KW', 'OM', 'QA'].includes(form.nationality) ? 'gcc_id' : 'iqama'
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const payload: Record<string, unknown> = { ...form }
    if (props.id) {
      const saved = await hrApi.update(props.id, payload)
      toast.success(t('hr.saved'))
      await router.push({ name: 'people.employee', params: { id: saved.id } })
    } else {
      delete payload.status
      payload.contract = { ...contract.value, starts_on: form.hired_on }
      const saved = await hrApi.create(payload)
      toast.success(t('hr.employee_added', { code: saved.code }))
      await router.push({ name: 'people.employee', params: { id: saved.id } })
    }
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader :title="id ? t('hr.edit_employee') : t('hr.new_employee')" />
    <PeopleTabs />
    <PageLoader v-if="loading" />
    <form v-else class="space-y-5" @submit.prevent="save">
      <AppCard :title="t('hr.personal')">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AppInput v-model="form.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
          <AppInput v-model="form.name_ar" :label="t('hr.name_ar')" :error="errors.name_ar" dir="rtl" />
          <AppSelect
            v-model="form.gender"
            :label="t('hr.gender')"
            :options="options('hr.genders', ['female', 'male'])"
            :error="errors.gender"
            required
          />
          <AppSelect
            v-model="form.nationality"
            :label="t('hr.nationality')"
            :options="nationalities"
            :error="errors.nationality"
            required
            @change="onNationality"
          />
          <AppSelect
            v-model="form.id_type"
            :label="t('hr.id_type')"
            :options="options('hr.id_types', ['national_id', 'iqama', 'gcc_id', 'passport'])"
            :error="errors.id_type"
          />
          <AppInput
            v-model="form.id_number"
            :label="t('hr.id_number')"
            :hint="t('hr.id_number_hint')"
            :error="errors.id_number"
            dir="ltr"
          />
          <AppInput v-model="form.birth_date" type="date" :label="t('hr.birth_date')" :error="errors.birth_date" />
          <AppSelect
            v-model="form.marital_status"
            :label="t('hr.marital_status')"
            :options="options('hr.marital', ['single', 'married', 'divorced', 'widowed'])"
            placeholder="—"
            :error="errors.marital_status"
          />
          <AppInput v-model="form.mobile" :label="t('hr.mobile')" :error="errors.mobile" dir="ltr" />
          <AppInput v-model="form.email" type="email" :label="t('hr.email')" :error="errors.email" dir="ltr" />
          <AppInput v-model="form.emergency_name" :label="t('hr.emergency_name')" :error="errors.emergency_name" />
          <AppInput v-model="form.emergency_phone" :label="t('hr.emergency_phone')" :error="errors.emergency_phone" dir="ltr" />
        </div>
        <AppTextarea v-model="form.address" class="mt-4" :label="t('hr.address')" :rows="2" :error="errors.address" />
      </AppCard>

      <AppCard :title="t('hr.job')">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AppSelect
            v-model="form.branch_id"
            :label="t('hr.branch')"
            :options="branches.map((b) => ({ value: b.id, label: name(b) }))"
            :error="errors.branch_id"
            required
          />
          <AppSelect
            v-model="form.department_id"
            :label="t('hr.department')"
            :options="departments.map((d) => ({ value: d.id as string | null, label: name(d) }))"
            placeholder="—"
            :error="errors.department_id"
          />
          <AppSelect
            v-model="form.position_id"
            :label="t('hr.position')"
            :options="positionOptions"
            placeholder="—"
            :error="errors.position_id"
          />
          <EmployeeSelect v-model="form.manager_id" :label="t('hr.manager')" :exclude="id" :error="errors.manager_id" />
          <AppInput v-model="form.hired_on" type="date" :label="t('hr.hired_on')" :error="errors.hired_on" required />
          <AppSelect
            v-if="id"
            v-model="form.status"
            :label="t('common.status')"
            :options="options('hr.status', ['probation', 'active', 'notice'])"
            :error="errors.status"
          />
          <AppSelect
            v-model="form.employment_type"
            :label="t('hr.employment_type')"
            :options="options('hr.employment_types', ['full_time', 'part_time'])"
          />
        </div>
        <div class="mt-4">
          <AppCheckbox v-model="form.ramadan_hours" :label="t('hr.ramadan_hours')" :description="t('hr.ramadan_hours_hint')" />
        </div>
      </AppCard>

      <AppCard v-if="!id" :title="t('hr.contract')">
        <ContractFields v-model="contract" :errors="errors" prefix="contract." :allowance-types="allowanceTypes" />
      </AppCard>

      <AppCard :title="t('hr.pay_and_gosi')">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AppSelect
            v-model="form.payment_method"
            :label="t('hr.payment_method')"
            :options="options('hr.payment_methods', ['bank', 'cash'])"
          />
          <template v-if="form.payment_method === 'bank'">
            <AppInput v-model="form.bank_name" :label="t('hr.bank_name')" :error="errors.bank_name" />
            <AppInput
              v-model="form.iban"
              :label="t('hr.iban')"
              placeholder="SA00 0000 0000 0000 0000 0000"
              :error="errors.iban"
              dir="ltr"
            />
          </template>
          <AppInput v-model="form.gosi_number" :label="t('hr.gosi_number')" :error="errors.gosi_number" dir="ltr" />
          <AppInput
            v-model="form.gosi_registered_on"
            type="date"
            :label="t('hr.gosi_registered_on')"
            :hint="isSaudi ? t('hr.gosi_registered_hint') : undefined"
            :error="errors.gosi_registered_on"
          />
        </div>
      </AppCard>

      <AppCard :title="t('hr.links')">
        <p class="mb-4 text-sm text-muted">{{ t('hr.links_hint') }}</p>
        <div class="grid gap-4 sm:grid-cols-2">
          <AppSelect
            v-model="form.user_id"
            :label="t('hr.user_account')"
            :options="users.map((u) => ({ value: u.id as string | null, label: `${u.name} (${u.email})` }))"
            placeholder="—"
            :error="errors.user_id"
          />
          <AppSelect
            v-model="form.staff_member_id"
            :label="t('hr.staff_member')"
            :options="staff.map((s) => ({ value: s.id as string | null, label: name(s) }))"
            placeholder="—"
            :error="errors.staff_member_id"
          />
        </div>
        <AppTextarea v-model="form.notes" class="mt-4" :label="t('hr.notes')" :rows="3" :error="errors.notes" />
      </AppCard>

      <div class="flex justify-end gap-2">
        <AppButton @click="router.back()">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" type="submit" :loading="saving">{{ t('common.save') }}</AppButton>
      </div>
    </form>
  </div>
</template>
