<script setup lang="ts">
import { CopyPlus, ExternalLink, FileCheck2, LocateFixed, Scissors, TriangleAlert, UserCog, Users, Warehouse } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import WeeklyHoursEditor from '@/components/hours/WeeklyHoursEditor.vue'
import MaintenanceEditor from '@/modules/branches/components/MaintenanceEditor.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { branchesApi, type BranchInput, type CopyWhat } from '@/modules/branches/api'
import type { AddressPart, Branch, BranchSetup, WeeklyHours } from '@/types/api'

/**
 * A branch and everything set per branch: details, contact and address, opening hours (which
 * bookings follow), the attendance location, running costs, and how far it is set up —
 * services and staff, its warehouse and e-invoicing.
 */
const props = defineProps<{ id?: string }>()
const { t, locale } = useI18n()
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

// ---------- Seller details for e-invoicing: the company's, or the branch's own ----------

const ADDRESS: AddressPart[] = ['street', 'building_number', 'district', 'city', 'postal_code', 'additional_number']
const own = reactive({ legal_name: false, vat_number: false, cr_number: false, address: false })
const seller = reactive({
  legal_name_en: '',
  legal_name_ar: '',
  vat_number: '',
  cr_number: '',
  address: Object.fromEntries(ADDRESS.map((p) => [p, ''])) as Record<AddressPart, string>,
})
const company = ref<Branch['company_seller'] | null>(null)
const loadedSeller = ref({ vat: '', cr: '' })

/** The seller fields to send: null wherever the branch uses the company's. */
function sellerInput(): Partial<BranchInput> {
  const address = Object.fromEntries(ADDRESS.map((p) => [p, seller.address[p].trim() || null]))
  return {
    legal_name_en: own.legal_name ? seller.legal_name_en.trim() || null : null,
    legal_name_ar: own.legal_name ? seller.legal_name_ar.trim() || null : null,
    vat_number: own.vat_number ? seller.vat_number.trim() || null : null,
    cr_number: own.cr_number ? seller.cr_number.trim() || null : null,
    national_address: own.address ? address : null,
  }
}
/** Changing the registration of a branch already signing invoices needs onboarding again. */
const reonboard = computed(
  () =>
    !!setup.value?.zatca &&
    ((own.vat_number ? seller.vat_number : '') !== loadedSeller.value.vat ||
      (own.cr_number ? seller.cr_number : '') !== loadedSeller.value.cr),
)
const companyAddress = computed(() =>
  ADDRESS.map((p) => company.value?.address?.[p])
    .filter(Boolean)
    .join('، '),
)

onMounted(async () => {
  const list = await branchesApi.list()
  others.value = list.filter((b) => b.id !== props.id)
  if (props.id) {
    const loaded = await branchesApi.get(props.id)
    branch.value = loaded
    setup.value = loaded.setup ?? null
    company.value = loaded.company_seller ?? null
    Object.assign(seller, {
      legal_name_en: loaded.legal_name_en ?? '',
      legal_name_ar: loaded.legal_name_ar ?? '',
      vat_number: loaded.vat_number ?? '',
      cr_number: loaded.cr_number ?? '',
    })
    for (const p of ADDRESS) seller.address[p] = loaded.national_address?.[p] ?? ''
    own.legal_name = !!(loaded.legal_name_en || loaded.legal_name_ar)
    own.vat_number = !!loaded.vat_number
    own.cr_number = !!loaded.cr_number
    own.address = ADDRESS.some((p) => loaded.national_address?.[p])
    loadedSeller.value = { vat: loaded.vat_number ?? '', cr: loaded.cr_number ?? '' }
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

const local = (b: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && b.name_ar) || b.name_en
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

// ---------- Attendance location ----------

const locating = ref(false)
function useMyLocation(): void {
  if (!navigator.geolocation) return toast.error(t('branches.location.unavailable'))
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      form.latitude = Math.round(pos.coords.latitude * 1e7) / 1e7
      form.longitude = Math.round(pos.coords.longitude * 1e7) / 1e7
      locating.value = false
    },
    () => {
      toast.error(t('branches.location.denied'))
      locating.value = false
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}
const mapLink = computed(() =>
  form.latitude != null && form.longitude != null ? `https://www.google.com/maps?q=${form.latitude},${form.longitude}` : null,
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
  if (editsSeller.value) Object.assign(input, sellerInput())
  try {
    if (props.id) {
      delete input.copy_from
      delete input.copy
      branch.value = await branchesApi.update(props.id, input)
      loadedSeller.value = { vat: own.vat_number ? seller.vat_number : '', cr: own.cr_number ? seller.cr_number : '' }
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

// ---------- Setup: copy from another branch, warehouse ----------

const copyOpen = ref(false)
const copyFrom = ref<string | null>(null)
const copyWhat = reactive<Record<CopyWhat, boolean>>({ services: true, staff: false })
const copying = ref(false)

function openCopy(): void {
  copyFrom.value = others.value.find((b) => b.is_active)?.id ?? null
  copyWhat.services = true
  copyWhat.staff = false
  copyOpen.value = true
}

async function runCopy(): Promise<void> {
  if (!props.id || !copyFrom.value) return
  const what = (Object.keys(copyWhat) as CopyWhat[]).filter((k) => copyWhat[k])
  if (!what.length) return
  copying.value = true
  try {
    const result = await branchesApi.copy(props.id, copyFrom.value, what)
    setup.value = result.setup
    toast.success(t('branches.copy.done', { services: result.copied.services, staff: result.copied.staff }))
    copyOpen.value = false
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    copying.value = false
  }
}

const makingWarehouse = ref(false)
async function makeWarehouse(): Promise<void> {
  if (!props.id) return
  makingWarehouse.value = true
  try {
    setup.value = await branchesApi.makeWarehouse(props.id)
    toast.success(t('branches.setup.warehouse_made'))
  } finally {
    makingWarehouse.value = false
  }
}

const zatcaTone = (s: string | undefined) => (s === 'active' ? 'success' : s === 'failed' ? 'danger' : 'warning')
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
    <form v-else class="grid gap-6 lg:grid-cols-3" @submit.prevent="save">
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
        <AppCard id="seller" :title="t('branches.seller.title')">
          <p class="mb-4 text-sm text-muted">{{ t('branches.seller.hint') }}</p>
          <fieldset :disabled="!editsSeller" class="space-y-5">
            <div v-for="part in ['vat_number', 'cr_number'] as const" :key="part">
              <p class="mb-2 text-sm font-medium text-ink-soft">{{ t(`branches.seller.${part}`) }}</p>
              <div class="grid gap-2 sm:grid-cols-2">
                <label
                  class="flex cursor-pointer flex-col rounded-xl border p-3"
                  :class="!own[part] ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'"
                >
                  <input v-model="own[part]" type="radio" class="sr-only" :value="false" />
                  <span class="text-sm font-medium text-ink">{{ t('branches.seller.same_as_company') }}</span>
                  <span class="text-xs text-muted" dir="ltr">{{ company?.[part] || t('branches.seller.not_set') }}</span>
                </label>
                <label
                  class="flex cursor-pointer flex-col rounded-xl border p-3"
                  :class="own[part] ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'"
                >
                  <input v-model="own[part]" type="radio" class="sr-only" :value="true" />
                  <span class="text-sm font-medium text-ink">{{ t('branches.seller.own') }}</span>
                  <span class="text-xs text-muted">{{ t(`branches.seller.${part}_own_hint`) }}</span>
                </label>
              </div>
              <AppInput
                v-if="own[part]"
                v-model="seller[part]"
                class="mt-2"
                :aria-label="t(`branches.seller.${part}`)"
                :placeholder="part === 'vat_number' ? '3xxxxxxxxxxxxx3' : '10 digits'"
                :error="errors[part]"
                dir="ltr"
                inputmode="numeric"
                :maxlength="part === 'vat_number' ? 15 : 10"
              />
            </div>

            <div>
              <p class="mb-2 text-sm font-medium text-ink-soft">{{ t('branches.seller.legal_name') }}</p>
              <AppCheckbox
                v-model="own.legal_name"
                :label="t('branches.seller.own_legal_name')"
                :description="t('branches.seller.company_value', { value: company?.legal_name_ar || company?.legal_name_en || '—' })"
              />
              <div v-if="own.legal_name" class="mt-2 grid gap-4 sm:grid-cols-2">
                <AppInput v-model="seller.legal_name_en" :label="t('branches.fields.name_en')" :error="errors.legal_name_en" />
                <AppInput v-model="seller.legal_name_ar" :label="t('branches.fields.name_ar')" :error="errors.legal_name_ar" dir="rtl" />
              </div>
            </div>

            <div>
              <p class="mb-2 text-sm font-medium text-ink-soft">{{ t('branches.seller.address') }}</p>
              <AppCheckbox
                v-model="own.address"
                :label="t('branches.seller.own_address')"
                :description="t('branches.seller.company_value', { value: companyAddress || '—' })"
              />
              <div v-if="own.address" class="mt-2 grid gap-4 sm:grid-cols-3">
                <AppInput
                  v-for="p in ADDRESS"
                  :key="p"
                  v-model="seller.address[p]"
                  :class="p === 'street' ? 'sm:col-span-2' : ''"
                  :label="t(`branches.seller.parts.${p}`)"
                  :error="errors[`national_address.${p}`]"
                  :dir="['building_number', 'postal_code', 'additional_number'].includes(p) ? 'ltr' : undefined"
                />
              </div>
            </div>
          </fieldset>
          <p v-if="!editsSeller" class="mt-4 text-xs text-muted">{{ t('branches.seller.read_only') }}</p>
          <p v-if="reonboard" class="mt-4 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            <TriangleAlert class="mt-0.5 size-4 shrink-0" />{{ t('branches.seller.reonboard') }}
          </p>
        </AppCard>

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
        <AppCard :title="t('branches.sections.location')">
          <p class="mb-4 text-sm text-muted">{{ t('branches.location.hint') }}</p>
          <div class="grid gap-4 sm:grid-cols-3">
            <AppInput
              v-model="form.latitude"
              :label="t('branches.location.latitude')"
              :error="errors.latitude"
              dir="ltr"
              inputmode="decimal"
            />
            <AppInput
              v-model="form.longitude"
              :label="t('branches.location.longitude')"
              :error="errors.longitude"
              dir="ltr"
              inputmode="decimal"
            />
            <AppInput
              v-model="form.attendance_radius"
              :label="t('branches.location.radius')"
              :error="errors.attendance_radius"
              type="number"
              min="20"
              max="5000"
              dir="ltr"
            />
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <AppButton size="sm" :icon="LocateFixed" :loading="locating" :disabled="!canEdit" @click="useMyLocation">{{
              t('branches.location.use_mine')
            }}</AppButton>
            <a
              v-if="mapLink"
              :href="mapLink"
              target="_blank"
              rel="noopener"
              class="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm text-primary hover:bg-surface-muted"
              ><ExternalLink class="size-3.5" />{{ t('branches.location.open_map') }}</a
            >
          </div>
        </AppCard>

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

        <AppCard v-else-if="setup" :title="t('branches.setup.title')" :padded="false">
          <ul class="divide-y divide-line">
            <li class="flex items-center gap-3 px-5 py-3.5">
              <Scissors class="size-4 shrink-0 text-subtle" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-medium text-ink">{{ t('branches.setup.services_n', { n: setup.services }) }}</span>
                <span class="block text-xs text-muted">{{ t('branches.setup.services_hint') }}</span>
              </span>
              <AppButton size="sm" variant="ghost" :to="{ name: 'services' }">{{ t('branches.setup.open') }}</AppButton>
            </li>
            <li class="flex items-center gap-3 px-5 py-3.5">
              <UserCog class="size-4 shrink-0 text-subtle" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-medium text-ink">{{ t('branches.setup.staff_n', { n: setup.staff }) }}</span>
                <span class="block text-xs text-muted">{{ t('branches.setup.staff_hint') }}</span>
              </span>
              <AppButton size="sm" variant="ghost" :to="{ name: 'staff' }">{{ t('branches.setup.open') }}</AppButton>
            </li>
            <li class="flex items-center gap-3 px-5 py-3.5">
              <Users class="size-4 shrink-0 text-subtle" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-medium text-ink">{{ t('branches.setup.users_n', { n: setup.users }) }}</span>
                <span class="block text-xs text-muted">{{ t('branches.setup.users_hint') }}</span>
              </span>
            </li>
            <li class="flex items-center gap-3 px-5 py-3.5">
              <Warehouse class="size-4 shrink-0" :class="setup.warehouse ? 'text-subtle' : 'text-warning'" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-medium text-ink">{{
                  setup.warehouse ? local(setup.warehouse) : t('branches.setup.warehouse_missing')
                }}</span>
                <span class="block text-xs text-muted">{{
                  setup.warehouse
                    ? t('branches.setup.warehouse_hint', { code: setup.warehouse.code })
                    : t('branches.setup.warehouse_needed')
                }}</span>
              </span>
              <AppButton v-if="setup.warehouse" size="sm" variant="ghost" :to="{ name: 'inventory.warehouses' }">{{
                t('branches.setup.open')
              }}</AppButton>
              <AppButton v-else-if="canEdit" size="sm" :loading="makingWarehouse" @click="makeWarehouse">{{
                t('branches.setup.make_warehouse')
              }}</AppButton>
            </li>
            <li class="flex items-center gap-3 px-5 py-3.5">
              <FileCheck2 class="size-4 shrink-0 text-subtle" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-medium text-ink">{{ t('branches.setup.zatca') }}</span>
                <AppBadge :tone="setup.zatca ? zatcaTone(setup.zatca.status) : 'neutral'" class="mt-1">{{
                  setup.zatca ? t(`branches.zatca.${setup.zatca.status}`) : t('branches.zatca.none')
                }}</AppBadge>
              </span>
              <AppButton size="sm" variant="ghost" :to="{ name: 'zatca' }">{{ t('branches.setup.open') }}</AppButton>
            </li>
          </ul>
          <div v-if="canEdit && others.length" class="border-t border-line p-4">
            <AppButton block :icon="CopyPlus" @click="openCopy">{{ t('branches.copy.button') }}</AppButton>
          </div>
        </AppCard>
      </div>
    </form>

    <AppDialog v-model:open="copyOpen" :title="t('branches.copy.title')">
      <div class="space-y-4">
        <p class="text-sm text-muted">{{ t('branches.copy.hint_existing') }}</p>
        <AppSelect v-model="copyFrom" :options="branchOptions" :label="t('branches.copy.from')" />
        <AppCheckbox v-model="copyWhat.services" :label="t('branches.copy.services')" :description="t('branches.copy.services_hint')" />
        <AppCheckbox v-model="copyWhat.staff" :label="t('branches.copy.staff')" :description="t('branches.copy.staff_hint')" />
      </div>
      <template #footer>
        <AppButton @click="copyOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="copying" :disabled="!copyFrom || (!copyWhat.services && !copyWhat.staff)" @click="runCopy">{{
          t('branches.copy.run')
        }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
