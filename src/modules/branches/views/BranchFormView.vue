<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import WeeklyHoursEditor from '@/components/hours/WeeklyHoursEditor.vue'
import BranchLocationCard from '@/modules/branches/components/BranchLocationCard.vue'
import BranchSellerCard from '@/modules/branches/components/BranchSellerCard.vue'
import BranchSetupCard from '@/modules/branches/components/BranchSetupCard.vue'
import MaintenanceEditor from '@/modules/branches/components/MaintenanceEditor.vue'
import { useBranchSeller } from '@/modules/branches/composables/useBranchSeller'
import { useLocalName } from '@/composables/useLocalName'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { branchesApi, type BranchInput } from '@/modules/branches/api'
import type { Branch, BranchSetup, WeeklyHours } from '@/types/api'

/**
 * A branch and everything set per branch: details, contact and address, opening hours (which
 * bookings follow), the attendance location, running costs, and how far it is set up —
 * services and staff, its warehouse and e-invoicing.
 */
const props = defineProps<{ id?: string }>()
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const toast = useToast()
const session = useSession()
const canEdit = computed(() => session.can('branches.manage'))
const seesCosts = computed(() => session.can('settings.manage'))
const editsSeller = computed(() => session.can('zatca.manage'))

const loading = ref(true)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const branch = ref<Branch | null>(null)
const setup = ref<BranchSetup | null>(null)
const others = ref<Branch[]>([])

const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']
const defaultHours = (): WeeklyHours =>
  Object.fromEntries(DAYS.map((d) => [d, d === 'fri' ? { open: '16:00', close: '23:00' } : { open: '10:00', close: '23:00' }]))

const form = reactive<BranchInput>({
  code: '',
  name_en: '',
  name_ar: '',
  phone: '',
  email: '',
  city: '',
  district: '',
  address_line: '',
  timezone: 'Asia/Riyadh',
  gender_policy: 'ladies',
  opening_hours: defaultHours(),
  maintenance_windows: [],
  is_active: true,
  latitude: null,
  longitude: null,
  attendance_radius: 150,
  monthly_overheads: null,
  stations: null,
  copy_from: null,
  copy: ['services', 'staff'],
})

const sellerDetails = useBranchSeller(setup)

onMounted(async () => {
  const list = await branchesApi.list()
  others.value = list.filter((b) => b.id !== props.id)
  if (props.id) {
    const loaded = await branchesApi.get(props.id)
    branch.value = loaded
    setup.value = loaded.setup ?? null
    sellerDetails.fill(loaded)
    Object.assign(form, {
      code: loaded.code,
      name_en: loaded.name_en,
      name_ar: loaded.name_ar,
      phone: loaded.phone?.replace(/^\+966/, '0') ?? '',
      email: loaded.email ?? '',
      city: loaded.city ?? '',
      district: loaded.district ?? '',
      address_line: loaded.address_line ?? '',
      timezone: loaded.timezone,
      gender_policy: loaded.gender_policy,
      opening_hours: loaded.opening_hours ?? defaultHours(),
      maintenance_windows: loaded.maintenance_windows ?? [],
      is_active: loaded.is_active,
      latitude: loaded.latitude ?? null,
      longitude: loaded.longitude ?? null,
      attendance_radius: loaded.attendance_radius ?? 150,
      monthly_overheads: loaded.monthly_overheads ?? null,
      stations: loaded.stations ?? null,
    })
  } else {
    form.copy_from = list.find((b) => b.is_active)?.id ?? null
  }
  loading.value = false
  // Opened from the e-invoicing page: go straight to the seller details.
  if (route.hash) setTimeout(() => document.querySelector(route.hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
})

const local = useLocalName()
const branchOptions = computed(() => others.value.map((b) => ({ value: b.id, label: `${local(b)} (${b.code})` })))

const timezones = computed(() => {
  const list = ['Asia/Riyadh', 'Asia/Dubai', 'Asia/Kuwait', 'Asia/Bahrain', 'Asia/Qatar', 'Asia/Muscat', 'Africa/Cairo']
  if (!list.includes(form.timezone)) list.unshift(form.timezone)
  return list.map((z) => ({ value: z, label: z.replace('_', ' ') }))
})

const policies = computed(() =>
  (['ladies', 'gents', 'mixed'] as const).map((p) => ({
    value: p,
    title: t(`branches.gender.${p}`),
    hint: t(`branches.gender_hint.${p}`),
  })),
)

const numberOrNull = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v))

// ---------- Save ----------

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const input: BranchInput = {
    ...form,
    phone: form.phone || null,
    email: form.email || null,
    city: form.city || null,
    district: form.district || null,
    address_line: form.address_line || null,
    latitude: numberOrNull(form.latitude),
    longitude: numberOrNull(form.longitude),
    attendance_radius: Number(form.attendance_radius) || 150,
    monthly_overheads: form.monthly_overheads === '' || form.monthly_overheads == null ? null : String(form.monthly_overheads),
    stations: numberOrNull(form.stations),
  }
  if (!seesCosts.value) {
    delete input.monthly_overheads
    delete input.stations
  }
  if (editsSeller.value) Object.assign(input, sellerDetails.input())
  try {
    if (props.id) {
      delete input.copy_from
      delete input.copy
      branch.value = await branchesApi.update(props.id, input)
      sellerDetails.saved()
      toast.success(t('branches.saved'))
    } else {
      if (!input.copy_from) delete input.copy
      const created = await branchesApi.create(input)
      toast.success(t('branches.created', { services: created.copied.services, staff: created.copied.staff }))
      await router.replace({ name: 'branches.edit', params: { id: created.id } })
    }
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) {
      errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
      toast.error(invalid.message)
    } else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

const title = computed(() => (props.id ? (branch.value ? local(branch.value) : t('branches.edit')) : t('branches.new')))
</script>

<template>
  <div>
    <PageHeader :title="title" :subtitle="branch ? branch.code : undefined">
      <template #actions>
        <AppButton :to="{ name: 'branches' }">{{ t('common.back') }}</AppButton>
        <AppButton v-if="canEdit" variant="primary" :loading="saving" @click="save">{{
          id ? t('common.save') : t('branches.create')
        }}</AppButton>
      </template>
    </PageHeader>

    <PageLoader v-if="loading" />
    <form v-else class="grid gap-6 lg:grid-cols-3 [&>*]:min-w-0" @submit.prevent="save">
      <div class="space-y-6 lg:col-span-2">
        <!-- Details -->
        <AppCard :title="t('branches.sections.details')">
          <div class="grid gap-4 sm:grid-cols-3">
            <AppInput v-model="form.code" :label="t('branches.fields.code')" :error="errors.code" required dir="ltr" maxlength="16" />
            <AppInput v-model="form.name_en" class="sm:col-span-2" :label="t('branches.fields.name_en')" :error="errors.name_en" required />
            <AppInput
              v-model="form.name_ar"
              class="sm:col-span-3"
              :label="t('branches.fields.name_ar')"
              :error="errors.name_ar"
              required
              dir="rtl"
            />
          </div>
          <p class="mt-5 mb-2 text-sm font-medium text-ink-soft">{{ t('branches.fields.gender_policy') }}</p>
          <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" :aria-label="t('branches.fields.gender_policy')">
            <label
              v-for="p in policies"
              :key="p.value"
              class="flex cursor-pointer flex-col rounded-xl border p-3"
              :class="form.gender_policy === p.value ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'"
            >
              <input v-model="form.gender_policy" type="radio" class="sr-only" :value="p.value" :disabled="!canEdit" />
              <span class="text-sm font-medium text-ink">{{ p.title }}</span>
              <span class="text-xs text-muted">{{ p.hint }}</span>
            </label>
          </div>
          <div class="mt-5">
            <AppCheckbox v-model="form.is_active" :label="t('branches.fields.active')" :description="t('branches.fields.active_hint')" />
          </div>
        </AppCard>

        <!-- Contact and address -->
        <AppCard :title="t('branches.sections.contact')">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput v-model="form.phone" :label="t('branches.fields.phone')" :error="errors.phone" dir="ltr" type="tel" />
            <AppInput v-model="form.email" :label="t('branches.fields.email')" :error="errors.email" dir="ltr" type="email" />
            <AppInput v-model="form.city" :label="t('branches.fields.city')" :error="errors.city" />
            <AppInput v-model="form.district" :label="t('branches.fields.district')" :error="errors.district" />
            <AppInput
              v-model="form.address_line"
              class="sm:col-span-2"
              :label="t('branches.fields.address')"
              :error="errors.address_line"
            />
            <AppSelect v-model="form.timezone" :options="timezones" :label="t('branches.fields.timezone')" :error="errors.timezone" />
          </div>
        </AppCard>

        <!-- Seller details for e-invoicing -->
        <BranchSellerCard :state="sellerDetails" :errors="errors" :edits-seller="editsSeller" />

        <!-- Opening hours -->
        <AppCard :title="t('branches.opening_hours')">
          <WeeklyHoursEditor
            v-model="form.opening_hours"
            :disabled="!canEdit"
            :error="Object.entries(errors).find(([k]) => k.startsWith('opening_hours'))?.[1]"
          />
          <p class="mt-3 text-xs text-muted">{{ t('branches.hours_hint') }}</p>
        </AppCard>

        <!-- Weekly maintenance closure -->
        <AppCard :title="t('branches.maintenance.title')">
          <p class="mb-3 text-sm text-muted">{{ t('branches.maintenance.hint') }}</p>
          <MaintenanceEditor
            v-model="form.maintenance_windows"
            :disabled="!canEdit"
            :error="Object.entries(errors).find(([k]) => k.startsWith('maintenance_windows'))?.[1]"
          />
        </AppCard>

        <!-- Attendance location -->
        <BranchLocationCard
          v-model:latitude="form.latitude"
          v-model:longitude="form.longitude"
          v-model:radius="form.attendance_radius"
          :errors="errors"
          :can-edit="canEdit"
        />

        <!-- Running costs -->
        <AppCard v-if="seesCosts" :title="t('branches.sections.costs')">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput
              v-model="form.monthly_overheads"
              :label="t('branches.fields.monthly_overheads')"
              :hint="t('branches.fields.monthly_overheads_hint')"
              :error="errors.monthly_overheads"
              type="number"
              min="0"
              step="0.01"
              dir="ltr"
            />
            <AppInput
              v-model="form.stations"
              :label="t('branches.fields.stations')"
              :hint="t('branches.fields.stations_hint')"
              :error="errors.stations"
              type="number"
              min="1"
              dir="ltr"
            />
          </div>
        </AppCard>
      </div>

      <!-- Setup -->
      <div class="space-y-6">
        <AppCard v-if="!id" :title="t('branches.copy.title')">
          <p class="mb-3 text-sm text-muted">{{ t('branches.copy.hint_new') }}</p>
          <AppSelect
            v-model="form.copy_from"
            :options="[{ value: null, label: t('branches.copy.nothing') }, ...branchOptions]"
            :label="t('branches.copy.from')"
          />
          <div v-if="form.copy_from" class="mt-3 space-y-2">
            <label class="flex items-center gap-2 text-sm"
              ><input v-model="form.copy" type="checkbox" value="services" class="size-4 accent-primary" />{{
                t('branches.copy.services')
              }}</label
            >
            <label class="flex items-center gap-2 text-sm"
              ><input v-model="form.copy" type="checkbox" value="staff" class="size-4 accent-primary" />{{
                t('branches.copy.staff')
              }}</label
            >
          </div>
          <p class="mt-3 text-xs text-muted">{{ t('branches.copy.warehouse_note') }}</p>
        </AppCard>

        <BranchSetupCard v-else-if="setup && id" v-model:setup="setup" :branch-id="id" :others="others" :can-edit="canEdit" />
      </div>
    </form>
  </div>
</template>
