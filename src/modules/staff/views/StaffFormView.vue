<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Search, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import CommissionBadge from '@/components/commission/CommissionBadge.vue'
import CommissionField from '@/components/commission/CommissionField.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import ColorInput from '@/components/ui/ColorInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { servicesApi } from '@/modules/services/api'
import { shiftsApi, staffApi, type StaffInput } from '@/modules/staff/api'
import StaffScheduleEditor from '@/modules/staff/components/StaffScheduleEditor.vue'
import type { Branch, CommissionLine, Service, ServiceCategory, StaffMember, StaffShift, UserSummary } from '@/types/api'

const props = defineProps<{ id?: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const toast = useToast()
const session = useSession()
const format = useFormat()

const staff = ref<StaffMember | null>(null)
const branches = ref<Branch[]>([])
const services = ref<Service[]>([])
const categories = ref<ServiceCategory[]>([])
const users = ref<UserSummary[]>([])
const earnings = ref<CommissionLine[] | null>(null)
const skillFilter = ref('')
const loading = ref(true)
const shifts = ref<StaffShift[]>([])
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const canEdit = computed(() => session.can('staff.manage'))

const form = reactive<StaffInput>({
  name_en: '',
  name_ar: '',
  mobile: '',
  email: '',
  gender: 'female',
  job_title_en: '',
  job_title_ar: '',
  home_branch_id: '',
  branches: [],
  services: [],
  user_id: null,
  hired_on: null,
  color: null,
  working_hours: null,
  schedule_mode: 'branch',
  shift_id: null,
  days_off: [],
  is_active: true,
  pay_type: 'salary_and_commission',
  monthly_cost: null,
  commission_type: null,
  commission_value: null,
})

const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''
const homeBranch = computed(() => branches.value.find((b) => b.id === form.home_branch_id) ?? null)

onMounted(async () => {
  const [branchList, serviceList, categoryList, shiftList] = await Promise.all([
    servicesApi.branches(),
    servicesApi.all(),
    servicesApi.categories(),
    shiftsApi.list(),
  ])
  shifts.value = shiftList
  branches.value = branchList
  services.value = serviceList
  categories.value = categoryList
  if (session.can('users.view')) users.value = await staffApi.users()
  form.home_branch_id = branchList[0]?.id ?? ''

  if (props.id) {
    const loaded = await staffApi.get(props.id)
    staff.value = loaded
    Object.assign(form, {
      ...loaded,
      mobile: loaded.mobile?.replace(/^\+966/, '0') ?? '',
      branches: (loaded.branches ?? []).map((b) => b.id),
      services: (loaded.services ?? []).map((s) => s.id),
      commission_type: loaded.commission_override?.type ?? null,
      commission_value: loaded.commission_override?.value ?? null,
    })
    if (session.can('staff.commissions')) earnings.value = await staffApi.commissions(props.id)
  }
  loading.value = false
})

/** Services grouped by category, narrowed by the filter box. */
const skillGroups = computed(() => {
  const term = skillFilter.value.trim().toLowerCase()
  const visible = services.value.filter((s) => !term || `${s.name_en} ${s.name_ar ?? ''}`.toLowerCase().includes(term))
  const groups = [
    ...categories.value.map((c) => ({ id: c.id, name: local(c.name_en, c.name_ar) })),
    { id: null, name: t('services.uncategorised') },
  ]
  return groups
    .map((group) => ({ ...group, services: visible.filter((s) => s.category_id === group.id) }))
    .filter((group) => group.services.length)
})

function toggleSkill(id: string, on: boolean): void {
  form.services = on ? [...new Set([...form.services, id])] : form.services.filter((s) => s !== id)
}

function toggleGroup(ids: string[], on: boolean): void {
  form.services = on ? [...new Set([...form.services, ...ids])] : form.services.filter((s) => !ids.includes(s))
}

function toggleBranch(id: string, on: boolean): void {
  form.branches = on ? [...new Set([...form.branches, id])] : form.branches.filter((b) => b !== id)
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const input: StaffInput = {
    ...form,
    mobile: form.mobile || null,
    email: form.email || null,
    commission_value: form.commission_value === null ? null : String(form.commission_value),
    monthly_cost: form.monthly_cost === null || form.monthly_cost === '' ? null : String(form.monthly_cost),
  }
  // Salary costs are only sent by people allowed to see them.
  if (!session.can('staff.salaries')) delete input.monthly_cost
  try {
    const saved = props.id ? await staffApi.update(props.id, input) : await staffApi.create(input)
    toast.success(props.id ? t('staff.saved') : t('staff.created', { code: saved.code }))
    if (props.id) {
      staff.value = saved
      form.branches = (saved.branches ?? []).map((b) => b.id)
      if (earnings.value) earnings.value = await staffApi.commissions(props.id)
    } else await router.replace({ name: 'staff.edit', params: { id: saved.id } })
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.id || !(await ask.confirm(t('staff.confirm_delete', { name: local(form.name_en, form.name_ar) })))) return
  try {
    await staffApi.remove(props.id)
    toast.success(t('staff.deleted'))
    await router.push({ name: 'staff' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="id ? local(form.name_en, form.name_ar) || t('staff.edit') : t('staff.new')" :subtitle="staff?.code">
      <template #actions>
        <AppButton v-if="id && canEdit" variant="ghost" :icon="Trash2" @click="remove">{{ t('common.delete') }}</AppButton>
        <AppButton :to="{ name: 'staff' }">{{ canEdit ? t('common.cancel') : t('common.back') }}</AppButton>
        <AppButton v-if="canEdit" type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>

    <PageLoader v-if="loading" />
    <fieldset v-else :disabled="!canEdit" class="grid gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <AppCard :title="t('staff.details')">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput v-model="form.name_en" :label="t('staff.name_en')" required :error="errors.name_en" />
            <AppInput v-model="form.name_ar" :label="t('staff.name_ar')" dir="rtl" :error="errors.name_ar" />
            <AppInput v-model="form.job_title_en" :label="t('staff.job_title_en')" :error="errors.job_title_en" />
            <AppInput v-model="form.job_title_ar" :label="t('staff.job_title_ar')" dir="rtl" :error="errors.job_title_ar" />
            <AppInput
              v-model="form.mobile"
              type="tel"
              dir="ltr"
              placeholder="05XXXXXXXX"
              :label="t('staff.mobile')"
              :error="errors.mobile"
            />
            <AppInput v-model="form.email" type="email" dir="ltr" :label="t('staff.email')" :error="errors.email" />
            <AppSelect
              v-model="form.gender"
              :label="t('clients.gender')"
              :options="[
                { value: 'female', label: t('clients.female') },
                { value: 'male', label: t('clients.male') },
              ]"
            />
            <AppInput v-model="form.hired_on" type="date" :label="t('staff.hired_on')" :error="errors.hired_on" />
          </div>
        </AppCard>

        <AppCard :title="t('staff.skills')">
          <template #actions>
            <span class="text-sm text-muted">{{ t('staff.service_count', { count: form.services.length }, form.services.length) }}</span>
          </template>
          <label class="relative mb-4 block">
            <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              v-model="skillFilter"
              type="search"
              :placeholder="t('staff.find_service')"
              class="h-10 w-full rounded-lg border border-line ps-9 pe-3 text-sm"
            />
          </label>
          <p v-if="errors.services" class="mb-3 text-sm text-danger">{{ errors.services }}</p>
          <div class="grid gap-5 md:grid-cols-2">
            <section v-for="group in skillGroups" :key="group.id ?? 'none'">
              <div class="mb-2 flex items-center justify-between border-b border-line pb-1.5">
                <h3 class="text-sm font-semibold text-ink">{{ group.name }}</h3>
                <button
                  v-if="canEdit"
                  type="button"
                  class="text-xs text-muted hover:text-ink hover:underline"
                  @click="
                    toggleGroup(
                      group.services.map((s) => s.id),
                      !group.services.every((s) => form.services.includes(s.id)),
                    )
                  "
                >
                  {{ group.services.every((s) => form.services.includes(s.id)) ? t('staff.clear_all') : t('staff.select_all') }}
                </button>
              </div>
              <div class="space-y-2">
                <AppCheckbox
                  v-for="service in group.services"
                  :key="service.id"
                  :model-value="form.services.includes(service.id)"
                  :label="local(service.name_en, service.name_ar)"
                  @update:model-value="(on) => toggleSkill(service.id, on)"
                />
              </div>
            </section>
          </div>
        </AppCard>

        <AppCard :title="t('staff.working_hours')">
          <template #actions>
            <AppButton size="sm" variant="ghost" :to="{ name: 'staff.shifts' }">{{ t('staff_shifts.manage') }}</AppButton>
          </template>
          <StaffScheduleEditor
            v-model:mode="form.schedule_mode"
            v-model:shift-id="form.shift_id"
            v-model:days-off="form.days_off"
            v-model:hours="form.working_hours"
            :shifts="shifts"
            :branch-hours="homeBranch?.opening_hours"
            :disabled="!canEdit"
            :errors="errors"
          />
          <p class="mt-3 text-xs text-muted">{{ t('staff.working_hours_hint') }}</p>
        </AppCard>

        <AppCard v-if="earnings" :title="t('staff.earnings')" :padded="false">
          <p v-if="!earnings.length" class="p-5 text-sm text-muted">{{ t('staff.no_skills_yet') }}</p>
          <table v-else class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('services.name') }}</th>
                <th class="px-5 py-2.5 text-end font-semibold">{{ t('commission.price_before_vat') }}</th>
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('commission.title') }}</th>
                <th class="px-5 py-2.5 text-end font-semibold">{{ t('commission.earns') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="line in earnings" :key="line.service?.id" class="border-b border-line last:border-0">
                <td class="px-5 py-2.5">
                  <RouterLink :to="{ name: 'services.edit', params: { id: line.service?.id } }" class="hover:underline">{{
                    local(line.service?.name_en, line.service?.name_ar)
                  }}</RouterLink>
                </td>
                <td class="px-5 py-2.5 text-end text-muted" dir="ltr">{{ format.money(line.net_price) }}</td>
                <td class="px-5 py-2.5">
                  <CommissionBadge :rate="line.commission" />
                  <span v-if="line.overridden" class="ms-2 text-xs text-muted">{{ t('commission.overrides_service') }}</span>
                </td>
                <td class="px-5 py-2.5 text-end font-medium" dir="ltr">{{ format.money(line.amount) }}</td>
              </tr>
            </tbody>
          </table>
        </AppCard>
      </div>

      <div class="space-y-6">
        <AppCard :title="t('staff.work')">
          <div class="grid gap-4">
            <AppSelect
              v-model="form.home_branch_id"
              :label="t('staff.home_branch')"
              required
              :options="branches.map((b) => ({ value: b.id, label: local(b.name_en, b.name_ar) }))"
              :error="errors.home_branch_id"
            />
            <div>
              <p class="mb-2 text-sm font-medium text-ink-soft">{{ t('staff.also_works_at') }}</p>
              <div class="space-y-2">
                <AppCheckbox
                  v-for="branch in branches.filter((b) => b.id !== form.home_branch_id)"
                  :key="branch.id"
                  :model-value="form.branches.includes(branch.id)"
                  :label="local(branch.name_en, branch.name_ar)"
                  @update:model-value="(on) => toggleBranch(branch.id, on)"
                />
              </div>
            </div>
            <AppSelect
              v-if="users.length"
              v-model="form.user_id"
              :label="t('staff.login')"
              :hint="t('staff.login_hint')"
              :placeholder="t('staff.no_login')"
              :options="users.map((u) => ({ value: u.id, label: `${u.name} · ${u.email}` }))"
              :error="errors.user_id"
            />
          </div>
        </AppCard>

        <AppCard :title="t('staff.pay')">
          <div class="grid gap-4">
            <AppSelect
              v-model="form.pay_type"
              :label="t('staff.pay_type')"
              :options="
                (['salary_and_commission', 'salary_only', 'commission_only'] as const).map((p) => ({
                  value: p,
                  label: t(`staff.pay_types.${p}`),
                }))
              "
              :error="errors.pay_type"
            />
            <AppInput
              v-if="session.can('staff.salaries') && form.pay_type !== 'commission_only'"
              v-model="form.monthly_cost"
              type="number"
              min="0"
              step="0.01"
              dir="ltr"
              :label="t('staff.monthly_cost')"
              :hint="t('staff.monthly_cost_hint')"
              :error="errors.monthly_cost"
            />
          </div>

          <div class="mt-5 border-t border-line pt-4">
            <p class="mb-3 text-sm font-semibold text-ink">{{ t('commission.title') }}</p>
            <p v-if="form.pay_type === 'salary_only'" class="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
              {{ t('staff.salary_only_note') }}
            </p>
            <template v-else>
              <CommissionField
                v-model:type="form.commission_type"
                v-model:value="form.commission_value"
                :inherited="null"
                :inherited-from="t('commission.from_services')"
                :error="errors.commission_value || errors.commission_type"
              />
              <p class="mt-3 text-xs text-muted">{{ t('commission.staff_rate_overrides_all') }}</p>
            </template>
          </div>
        </AppCard>

        <AppCard :title="t('services.options')">
          <div class="space-y-3">
            <AppCheckbox v-model="form.is_active" :label="t('common.active')" />
            <ColorInput v-model="form.color" :label="t('staff.calendar_colour')" />
          </div>
        </AppCard>
      </div>
    </fieldset>
  </form>
</template>
