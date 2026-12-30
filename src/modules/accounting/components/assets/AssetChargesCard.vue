<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type AssetChargeRow } from '../../api'
import { useBooks } from '../../shared'

/**
 * Charges for a lost asset, taken from the salary of the employee who held it. Her line manager or
 * payroll approves (the amount can be lowered, never raised) or rejects, which writes the loss off.
 */
const props = defineProps<{ charges: AssetChargeRow[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const { local, amount } = useBooks()

const TONES = { pending: 'warning', approved: 'success', rejected: 'neutral' } as const

const deciding = ref<AssetChargeRow | null>(null)
const approve = ref(true)
const form = reactive({ amount: '', months: '1', note: '' })
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const open = computed({
  get: () => deciding.value !== null,
  set: (shown: boolean) => {
    if (!shown) deciding.value = null
  },
})

function decide(charge: AssetChargeRow, yes: boolean): void {
  deciding.value = charge
  approve.value = yes
  Object.assign(form, { amount: charge.amount, months: String(charge.months), note: '' })
  errors.value = {}
}

async function save(): Promise<void> {
  if (!deciding.value) return
  saving.value = true
  errors.value = {}
  try {
    await accountingApi.decideAssetCharge(deciding.value.id, {
      approve: approve.value,
      note: form.note.trim() || null,
      amount: approve.value ? String(form.amount) : null,
      months: approve.value ? Number(form.months) : null,
    })
    toast.success(t(approve.value ? 'assets.charges.approved' : 'assets.charges.rejected'))
    deciding.value = null
    emit('changed')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppCard :title="t('assets.charges.title')" :padded="false">
    <ul class="divide-y divide-line">
      <li v-for="charge in props.charges" :key="charge.id" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
        <div class="min-w-0">
          <p class="font-medium">
            {{ charge.employee ? local(charge.employee.name_en, charge.employee.name_ar) : '' }}
            <bdi dir="ltr" class="text-xs text-muted">{{ charge.code }}</bdi>
          </p>
          <p class="text-xs text-muted">
            <bdi dir="ltr">{{ amount(charge.amount) }}</bdi> · {{ t('assets.charges.over', { n: charge.months }, charge.months) }}
            <template v-if="charge.first_month"> · {{ t('assets.charges.from', { month: format.month(charge.first_month) }) }}</template>
          </p>
          <p v-if="charge.decision_note" class="text-xs text-muted">{{ charge.decision_note }}</p>
        </div>
        <div class="flex items-center gap-2">
          <AppBadge :tone="TONES[charge.status]">{{ t(`assets.charges.status.${charge.status}`) }}</AppBadge>
          <template v-if="charge.status === 'pending' && charge.can_decide">
            <AppButton size="sm" variant="primary" @click="decide(charge, true)">{{ t('assets.charges.approve') }}</AppButton>
            <AppButton size="sm" @click="decide(charge, false)">{{ t('assets.charges.reject') }}</AppButton>
          </template>
        </div>
      </li>
    </ul>

    <AppDialog v-model:open="open" :title="t(approve ? 'assets.charges.approve' : 'assets.charges.reject')">
      <form id="asset-charge-form" class="grid gap-4" @submit.prevent="save">
        <p class="text-sm text-muted">{{ t(approve ? 'assets.charges.approve_hint' : 'assets.charges.reject_hint') }}</p>
        <div v-if="approve" class="grid gap-4 sm:grid-cols-2">
          <AppInput
            v-model="form.amount"
            type="number"
            min="0"
            step="0.01"
            :max="deciding?.amount"
            dir="ltr"
            :label="t('assets.lost.charge_amount')"
            :hint="t('assets.charges.lower_only')"
            :error="errors.amount"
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
        <AppTextarea v-model="form.note" :label="t('assets.charges.note')" :error="errors.note" :required="!approve" />
      </form>
      <template #footer>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton :variant="approve ? 'primary' : 'danger'" type="submit" form="asset-charge-form" :loading="saving">
          {{ t(approve ? 'assets.charges.approve' : 'assets.charges.reject') }}
        </AppButton>
      </template>
    </AppDialog>
  </AppCard>
</template>
