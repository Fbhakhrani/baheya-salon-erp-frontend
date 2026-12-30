<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type AccountRef, type AssetCategory, type CostCenter, type FixedAsset } from '../../api'
import { today, useBooks } from '../../shared'

const open = defineModel<boolean>('open', { required: true })
/**
 * Adding an asset by hand (one already owned) or changing one. Its category gives the account and
 * useful life; once depreciation is booked, its cost and how it is spread are fixed.
 */
const props = defineProps<{ asset: FixedAsset | null; categories: AssetCategory[]; accounts: AccountRef[]; costCenters: CostCenter[] }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const toast = useToast()
const { local } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()

const blank = () => ({
  name_en: '',
  name_ar: '',
  serial_number: '',
  location: '',
  category_id: '',
  account_id: '',
  branch_id: '',
  cost_center_id: '',
  cost: '',
  salvage: '0',
  in_service_on: today(),
  useful_life_months: '',
  reference: '',
  notes: '',
})
const form = reactive(blank())
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const locked = computed(() => !!props.asset && Number(props.asset.depreciated) > 0)
/** A bought asset keeps the account and category its receipt booked it to. */
const booked = computed(() => locked.value || !!props.asset?.bought)
const active = computed(() => props.categories.filter((c) => c.is_active || c.id === form.category_id))

watch(open, (shown) => {
  if (!shown) return
  void loadBranches().catch(() => undefined)
  const a = props.asset
  Object.assign(
    form,
    a
      ? {
          name_en: a.name_en,
          name_ar: a.name_ar ?? '',
          serial_number: a.serial_number ?? '',
          location: a.location ?? '',
          category_id: a.category_id ?? '',
          account_id: a.account_id,
          branch_id: a.branch_id ?? '',
          cost_center_id: a.cost_center_id ?? '',
          cost: a.cost,
          salvage: a.salvage,
          in_service_on: a.in_service_on,
          useful_life_months: String(a.useful_life_months),
          reference: a.reference ?? '',
          notes: a.notes ?? '',
        }
      : blank(),
  )
  errors.value = {}
})

// A category chosen fills in its account and life (both can still be changed).
watch(
  () => form.category_id,
  (id, before) => {
    const category = props.categories.find((c) => c.id === id)
    if (!category || !open.value || (props.asset && before === '')) return
    // Back on its own category: its own account and life again.
    const own = props.asset && id === props.asset.category_id
    form.account_id = own && props.asset ? props.asset.account_id : category.account_id
    form.useful_life_months = String(own && props.asset ? props.asset.useful_life_months : category.useful_life_months)
  },
)

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const text = (v: string | number | null | undefined) => String(v ?? '').trim()
  try {
    await accountingApi.saveFixedAsset(
      {
        name_en: text(form.name_en),
        name_ar: text(form.name_ar) || null,
        serial_number: text(form.serial_number) || null,
        location: text(form.location) || null,
        category_id: form.category_id || null,
        account_id: form.account_id,
        branch_id: form.branch_id || null,
        cost_center_id: form.cost_center_id || null,
        cost: text(form.cost),
        salvage: text(form.salvage) || '0',
        in_service_on: form.in_service_on,
        useful_life_months: Number(text(form.useful_life_months)),
        reference: text(form.reference) || null,
        notes: text(form.notes) || null,
      },
      props.asset?.id,
    )
    toast.success(t('assets.saved'))
    open.value = false
    emit('saved')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="asset ? asset.code : t('assets.add')" size="lg">
    <form id="asset-form" class="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" @submit.prevent="save">
      <AppInput v-model="form.name_en" :label="t('assets.name_en')" :error="errors.name_en" required />
      <AppInput v-model="form.name_ar" :label="t('assets.name_ar')" :error="errors.name_ar" dir="rtl" />
      <AppSelect
        v-model="form.category_id"
        :label="t('assets.category')"
        :options="[
          { value: '', label: t('assets.pick_category') },
          ...active.map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) })),
        ]"
        :error="errors.category_id"
        :disabled="booked"
        required
      />
      <AppSelect
        v-model="form.account_id"
        :label="t('assets.account')"
        :options="[
          { value: '', label: '—' },
          ...accounts.map((a) => ({ value: a.id, label: `${a.code} · ${local(a.name_en, a.name_ar)}` })),
        ]"
        :error="errors.account_id"
        :disabled="booked"
      />
      <AppInput v-model="form.serial_number" :label="t('assets.serial_number')" :error="errors.serial_number" dir="ltr" />
      <AppInput v-model="form.location" :label="t('assets.location')" :hint="t('assets.location_hint')" :error="errors.location" />
      <AppSelect
        v-model="form.branch_id"
        :label="t('accounting.branch')"
        :options="[
          { value: '', label: t('accounting.bills.pick_branch') },
          ...branches.map((b) => ({ value: b.id, label: local(b.name_en, b.name_ar) })),
        ]"
        :error="errors.branch_id"
        :disabled="!!asset"
        required
      />
      <AppSelect
        v-model="form.cost_center_id"
        :label="t('assets.cost_center')"
        :options="[{ value: '', label: '—' }, ...costCenters.map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) }))]"
        :error="errors.cost_center_id"
      />
      <AppInput
        v-model="form.in_service_on"
        type="date"
        :label="t('assets.in_service_on')"
        :error="errors.in_service_on"
        :disabled="locked"
        required
      />
      <AppInput
        v-model="form.cost"
        type="number"
        step="0.01"
        min="0.01"
        dir="ltr"
        :label="t('assets.cost')"
        :hint="t('assets.cost_hint')"
        :error="errors.cost"
        :disabled="booked"
        required
      />
      <AppInput
        v-model="form.salvage"
        type="number"
        step="0.01"
        min="0"
        dir="ltr"
        :label="t('assets.salvage')"
        :hint="t('assets.salvage_hint')"
        :error="errors.salvage"
        :disabled="locked"
      />
      <AppInput
        v-model="form.useful_life_months"
        type="number"
        step="1"
        min="1"
        max="600"
        dir="ltr"
        :label="t('assets.life_months')"
        :error="errors.useful_life_months"
        :disabled="locked"
      />
      <AppInput
        v-model="form.reference"
        :label="t('assets.reference')"
        :hint="t('assets.reference_hint')"
        :error="errors.reference"
        dir="ltr"
      />
      <AppTextarea v-model="form.notes" :label="t('accounting.transfers.notes')" :error="errors.notes" class="sm:col-span-2" />
      <p v-if="locked" class="text-xs text-muted sm:col-span-2">{{ t('assets.locked') }}</p>
      <p v-if="asset && !locked" class="text-xs text-muted sm:col-span-2">{{ t('assets.branch_moves_hint') }}</p>
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="asset-form" :loading="saving">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
