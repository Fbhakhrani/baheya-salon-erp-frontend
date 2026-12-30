<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import { purchasingApi, type PayAccount } from '@/modules/purchasing/api'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type FixedAsset } from '../../api'
import { today, useBooks } from '../../shared'

const open = defineModel<boolean>('open', { required: true })
/** lost: disposed of as lost, perhaps still with the employee who held it (no sale). */
/** chargeable: lost while held, and the business allows charging the employee who held it. */
const props = defineProps<{ asset: FixedAsset | null; lost?: boolean; chargeable?: boolean }>()
const emit = defineEmits<{ disposed: [] }>()
/** Taking an asset out of use: thrown away, or sold for a price booked against what was left of its cost. */
const VAT_RATE = 0.15
const { t } = useI18n()
const toast = useToast()
const { local, amount } = useBooks()

const blank = () => ({
  date: today(),
  sale_price: '',
  sale_vat: '',
  sale_account_id: '',
  notes: '',
  handling: 'write_off' as 'write_off' | 'charge',
  charge_amount: '',
  months: '1',
})
const form = reactive(blank())
/** Charging the employee who held it is offered for a held asset, when the business allows it. */
const canCharge = computed(() => !!props.lost && !!props.chargeable && !!props.asset?.employee)
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const moneyAccounts = ref<PayAccount[]>([])
const sold = computed(() => !props.lost && Number(form.sale_price) > 0)
/** Price less what is left of the cost: above 0 a gain, below a loss. */
const result = computed(() =>
  props.asset ? Math.round(((sold.value ? Number(form.sale_price) : 0) - Number(props.asset.book_value)) * 100) / 100 : 0,
)
const resultText = computed(() => {
  if (result.value === 0) return t('assets.no_gain_loss')
  return result.value < 0 ? t('assets.loss_of', { amount: amount(-result.value) }) : t('assets.gain_of', { amount: amount(result.value) })
})

watch(open, (shown) => {
  if (!shown) return
  Object.assign(form, blank(), { charge_amount: props.asset ? Number(props.asset.book_value).toFixed(2) : '' })
  errors.value = {}
  if (!moneyAccounts.value.length)
    void purchasingApi
      .payAccounts()
      .then((list) => (moneyAccounts.value = list))
      .catch(() => undefined)
})

// VAT is filled in at 15% of the price; set it to 0 for a sale without VAT.
watch(
  () => form.sale_price,
  (price) => {
    form.sale_vat = Number(price) > 0 ? (Math.round(Number(price) * VAT_RATE * 100) / 100).toFixed(2) : ''
  },
)

async function dispose(): Promise<void> {
  if (!props.asset) return
  saving.value = true
  try {
    await accountingApi.disposeFixedAsset(props.asset.id, {
      date: form.date,
      sale_price: sold.value ? form.sale_price : null,
      sale_vat: sold.value ? form.sale_vat || '0' : null,
      sale_account_id: sold.value ? form.sale_account_id || null : null,
      branch_id: null,
      notes: form.notes.trim() || null,
      lost: props.lost ?? false,
      handling: canCharge.value ? form.handling : null,
      charge_amount: canCharge.value && form.handling === 'charge' ? String(form.charge_amount) : null,
      months: canCharge.value && form.handling === 'charge' ? Number(form.months) : null,
    })
    toast.success(t('assets.disposed_done', { code: props.asset.code }))
    open.value = false
    emit('disposed')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="lost ? t('assets.lost.title') : t('assets.dispose')">
    <template v-if="asset">
      <p class="mb-4 text-sm text-ink-soft">
        {{
          lost
            ? t('assets.lost.hint', { name: local(asset.name_en, asset.name_ar), value: amount(asset.book_value) })
            : t('assets.dispose_hint', { name: local(asset.name_en, asset.name_ar), value: amount(asset.book_value) })
        }}
      </p>
      <p v-if="lost && asset.employee" class="mb-4 rounded-lg bg-warning-soft px-3 py-2 text-sm">
        {{ t('assets.lost.held_by', { name: local(asset.employee.name_en, asset.employee.name_ar) }) }}
      </p>
      <form id="dispose-form" class="grid gap-4" @submit.prevent="dispose">
        <AppInput v-model="form.date" type="date" :max="today()" :label="t('accounting.date')" :error="errors.date" required />
        <div v-if="!lost" class="grid gap-4 sm:grid-cols-2">
          <AppInput
            v-model="form.sale_price"
            type="number"
            min="0"
            step="0.01"
            :label="t('assets.sale_price')"
            :hint="t('assets.sale_price_hint')"
            :error="errors.sale_price"
            dir="ltr"
          />
          <AppInput
            v-if="sold"
            v-model="form.sale_vat"
            type="number"
            min="0"
            step="0.01"
            :label="t('assets.sale_vat')"
            :hint="t('assets.sale_vat_hint')"
            :error="errors.sale_vat"
            dir="ltr"
          />
        </div>
        <AppSelect
          v-if="sold"
          v-model="form.sale_account_id"
          :label="t('assets.sale_account')"
          :options="[
            { value: '', label: t('accounting.pick_account') },
            ...moneyAccounts.map((a) => ({ value: a.id, label: `${a.code} · ${local(a.name_en, a.name_ar)}` })),
          ]"
          :error="errors.sale_account_id"
          required
        />
        <p
          class="rounded-lg bg-surface-muted px-3 py-2 text-sm"
          :class="result < 0 ? 'text-danger' : result > 0 ? 'text-success' : 'text-ink-soft'"
        >
          {{ resultText }}
        </p>
        <fieldset v-if="canCharge" class="space-y-2">
          <legend class="mb-1 text-sm font-medium text-ink">{{ t('assets.lost.handling') }}</legend>
          <label
            v-for="h in ['write_off', 'charge'] as const"
            :key="h"
            class="flex cursor-pointer gap-3 rounded-lg border p-3 text-sm"
            :class="form.handling === h ? 'border-primary bg-primary/5' : 'border-line hover:bg-surface-muted'"
          >
            <input v-model="form.handling" type="radio" :value="h" class="mt-0.5 accent-(--color-primary)" />
            <span>
              <span class="block font-medium">{{ t(`assets.lost.handlings.${h}`) }}</span>
              <span class="block text-xs text-muted">{{ t(`assets.lost.handlings.${h}_hint`) }}</span>
            </span>
          </label>
          <p v-if="errors.handling" class="text-xs text-danger">{{ errors.handling }}</p>
          <div v-if="form.handling === 'charge'" class="grid gap-4 sm:grid-cols-2">
            <AppInput
              v-model="form.charge_amount"
              type="number"
              min="0"
              step="0.01"
              :max="asset.book_value"
              dir="ltr"
              :label="t('assets.lost.charge_amount')"
              :hint="t('assets.lost.charge_amount_hint', { value: amount(asset.book_value) })"
              :error="errors.charge_amount"
              required
            />
            <AppInput
              v-model="form.months"
              type="number"
              min="1"
              max="12"
              dir="ltr"
              :label="t('assets.lost.months')"
              :error="errors.months"
              required
            />
          </div>
        </fieldset>
        <AppTextarea
          v-model="form.notes"
          :label="lost ? t('assets.lost.how') : t('assets.dispose_reason')"
          :error="errors.notes"
          :required="lost"
        />
      </form>
    </template>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="danger" type="submit" form="dispose-form" :loading="saving">{{
        lost ? t('assets.lost.title') : t('assets.dispose')
      }}</AppButton>
    </template>
  </AppDialog>
</template>
