<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Trash2 } from 'lucide-vue-next'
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
import AppTextarea from '@/components/ui/AppTextarea.vue'
import ColorInput from '@/components/ui/ColorInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import RecipeCard from '@/modules/services/components/RecipeCard.vue'
import ServiceCostCard from '@/modules/services/components/ServiceCostCard.vue'
import { servicesApi, type ServiceInput } from '@/modules/services/api'
import { useSettings } from '@/modules/settings/store'
import type { Branch, CommissionLine, Service, ServiceCategory } from '@/types/api'

const props = defineProps<{ id?: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const toast = useToast()
const session = useSession()
const settings = useSettings()
const format = useFormat()

const service = ref<Service | null>(null)
const branches = ref<Branch[]>([])
const categories = ref<ServiceCategory[]>([])
const earnings = ref<CommissionLine[] | null>(null)
const loading = ref(true)
/** Bumped after each save so the cost card reloads. */
const savedVersion = ref(0)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const canEdit = computed(() => session.can('services.manage'))

const form = reactive<Omit<ServiceInput, 'branches'>>({
  category_id: null,
  name_en: '',
  name_ar: '',
  description: '',
  duration_minutes: 60,
  price: '',
  gender: 'ladies',
  online_booking: true,
  color: null,
  is_active: true,
  commission_type: null,
  commission_value: null,
})

/** Branch id → offered? and its own price (empty = service price). */
const offered = reactive<Record<string, { on: boolean; price: string }>>({})

const name = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en

/** A ladies-only branch cannot offer a gents service, and the other way round. */
function clashes(branch: Branch): boolean {
  return (form.gender === 'ladies' && branch.gender_policy === 'gents') || (form.gender === 'gents' && branch.gender_policy === 'ladies')
}

onMounted(async () => {
  const [branchList, categoryList] = await Promise.all([servicesApi.branches(), servicesApi.categories(), settings.load()])
  branches.value = branchList
  categories.value = categoryList
  for (const branch of branchList) offered[branch.id] = { on: !props.id && !clashes(branch), price: '' }

  if (props.id) {
    const loaded = await servicesApi.get(props.id)
    service.value = loaded
    Object.assign(form, {
      category_id: loaded.category_id,
      name_en: loaded.name_en,
      name_ar: loaded.name_ar,
      description: loaded.description,
      duration_minutes: loaded.duration_minutes,
      price: loaded.price,
      gender: loaded.gender,
      online_booking: loaded.online_booking,
      color: loaded.color,
      is_active: loaded.is_active,
      commission_type: loaded.commission_override?.type ?? null,
      commission_value: loaded.commission_override?.value ?? null,
    })
    for (const branch of loaded.branches ?? []) offered[branch.id] = { on: true, price: branch.own_price ?? '' }
    if (session.can('staff.commissions')) earnings.value = await servicesApi.commissions(props.id)
  }
  loading.value = false
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const input: ServiceInput = {
    ...form,
    price: String(form.price),
    commission_value: form.commission_value === null ? null : String(form.commission_value),
    branches: Object.entries(offered)
      .filter(([, branch]) => branch.on)
      .map(([branchId, branch]) => ({ branch_id: branchId, price: branch.price === '' ? null : String(branch.price) })),
  }
  try {
    const saved = props.id ? await servicesApi.update(props.id, input) : await servicesApi.create(input)
    toast.success(props.id ? t('services.saved') : t('services.created', { code: saved.code }))
    if (props.id) {
      service.value = saved
      savedVersion.value++
      if (earnings.value) earnings.value = await servicesApi.commissions(props.id)
    } else await router.replace({ name: 'services.edit', params: { id: saved.id } })
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.id || !(await ask.confirm(t('services.confirm_delete', { name: name(form) })))) return
  try {
    await servicesApi.remove(props.id)
    toast.success(t('services.deleted'))
    await router.push({ name: 'services' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

const defaultRate = computed(() =>
  settings.values ? { type: settings.values.commission_type, value: String(settings.values.commission_value) } : null,
)
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="id ? name(form) || t('services.edit') : t('services.new')" :subtitle="service?.code">
      <template #actions>
        <AppButton v-if="id && canEdit" variant="ghost" :icon="Trash2" @click="remove">{{ t('common.delete') }}</AppButton>
        <AppButton :to="{ name: 'services' }">{{ canEdit ? t('common.cancel') : t('common.back') }}</AppButton>
        <AppButton v-if="canEdit" type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>

    <PageLoader v-if="loading" />
    <fieldset v-else :disabled="!canEdit" class="grid gap-6 xl:grid-cols-3 [&>*]:min-w-0">
      <div class="space-y-6 xl:col-span-2">
        <AppCard :title="t('services.details')">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput v-model="form.name_en" :label="t('services.name_en')" required :error="errors.name_en" />
            <AppInput v-model="form.name_ar" :label="t('services.name_ar')" dir="rtl" :error="errors.name_ar" />
            <AppSelect
              v-model="form.category_id"
              :label="t('services.category')"
              :placeholder="t('common.none')"
              :options="categories.map((c) => ({ value: c.id, label: name(c) }))"
              :error="errors.category_id"
            />
            <AppSelect
              v-model="form.gender"
              :label="t('services.for')"
              :options="(['ladies', 'gents', 'all'] as const).map((g) => ({ value: g, label: t(`services.gender.${g}`) }))"
              :error="errors.gender"
            />
            <AppInput
              v-model="form.duration_minutes"
              type="number"
              min="5"
              step="5"
              dir="ltr"
              :label="t('services.duration_minutes')"
              required
              :error="errors.duration_minutes"
            />
            <AppInput
              v-model="form.price"
              type="number"
              min="0"
              step="0.01"
              dir="ltr"
              :label="t('services.price_incl_vat')"
              required
              :error="errors.price"
            />
            <AppTextarea v-model="form.description" class="sm:col-span-2" :label="t('services.description')" :error="errors.description" />
          </div>
        </AppCard>

        <AppCard :title="t('services.where_offered')">
          <p class="mb-4 text-sm text-ink-soft">{{ t('services.where_offered_hint') }}</p>
          <p v-if="errors.branches" class="mb-3 text-sm text-danger">{{ errors.branches }}</p>
          <ul class="divide-y divide-line rounded-lg border border-line">
            <li v-for="branch in branches" :key="branch.id" class="flex flex-wrap items-center gap-3 px-4 py-3">
              <AppCheckbox
                v-model="offered[branch.id]!.on"
                class="min-w-48 flex-1"
                :label="name(branch)"
                :disabled="clashes(branch) && !offered[branch.id]!.on"
              />
              <span v-if="clashes(branch)" class="text-xs text-warning">{{
                t('services.gender_clash', { policy: t(`branches.gender.${branch.gender_policy}`) })
              }}</span>
              <label v-if="offered[branch.id]!.on" class="flex items-center gap-2 text-sm text-muted">
                {{ t('services.branch_price') }}
                <input
                  v-model="offered[branch.id]!.price"
                  type="number"
                  min="0"
                  step="0.01"
                  dir="ltr"
                  :placeholder="form.price ? String(form.price) : ''"
                  class="h-9 w-28 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
                />
              </label>
            </li>
          </ul>
        </AppCard>

        <RecipeCard v-if="id && session.can('inventory.view')" :service-id="id" :can-edit="canEdit" @saved="savedVersion++" />

        <AppCard v-if="earnings" :title="t('services.who_can_do_it')" :padded="false">
          <p v-if="!earnings.length" class="p-5 text-sm text-muted">{{ t('services.nobody_yet') }}</p>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-line text-xs text-muted">
                  <th class="px-5 py-2.5 text-start font-semibold">{{ t('staff.name') }}</th>
                  <th class="px-5 py-2.5 text-start font-semibold">{{ t('commission.title') }}</th>
                  <th class="px-5 py-2.5 text-end font-semibold">{{ t('commission.earns') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="line in earnings" :key="line.staff?.id" class="border-b border-line last:border-0">
                  <td class="px-5 py-2.5">
                    <RouterLink :to="{ name: 'staff.edit', params: { id: line.staff?.id } }" class="font-medium hover:underline">{{
                      line.staff ? name(line.staff) : ''
                    }}</RouterLink>
                  </td>
                  <td class="px-5 py-2.5">
                    <CommissionBadge :rate="line.commission" />
                    <span v-if="line.overridden" class="ms-2 text-xs text-muted">{{ t('commission.overrides_service') }}</span>
                  </td>
                  <td class="px-5 py-2.5 text-end font-medium" dir="ltr">{{ format.money(line.amount) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="earnings.length" class="border-t border-line px-5 py-2.5 text-xs text-muted">
            {{ t('commission.before_vat', { price: format.money(earnings[0]!.net_price) }) }}
          </p>
        </AppCard>
      </div>

      <div class="space-y-6">
        <AppCard :title="t('commission.title')">
          <CommissionField
            v-model:type="form.commission_type"
            v-model:value="form.commission_value"
            :inherited="defaultRate"
            :inherited-from="t('commission.from_default')"
            :error="errors.commission_value || errors.commission_type"
          />
          <p class="mt-3 text-xs text-muted">{{ t('commission.staff_rate_wins') }}</p>
        </AppCard>

        <AppCard :title="t('services.options')">
          <div class="space-y-3">
            <AppCheckbox v-model="form.online_booking" :label="t('services.online_booking')" />
            <AppCheckbox v-model="form.is_active" :label="t('common.active')" />
            <ColorInput v-model="form.color" :label="t('services.color')" />
          </div>
        </AppCard>
      </div>
      <ServiceCostCard
        v-if="id && session.can('costing.view')"
        class="xl:col-span-3"
        :service-id="id"
        :version="savedVersion"
        :staff="(earnings ?? []).map((line) => ({ id: line.staff!.id, name: name(line.staff!) }))"
      />
    </fieldset>
  </form>
</template>
