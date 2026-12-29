<script setup lang="ts">
import DuplicateReason from '@/modules/purchasing/components/DuplicateReason.vue'
import { useCurrencies } from '@/modules/accounting/currency'
import { Trash2 } from 'lucide-vue-next'
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { accountingApi, type Account, type BillDetail } from '../api'
import { fieldErrors, today, useBooks } from '../shared'
import AccountSelect from './AccountSelect.vue'

/** A posted bill's payments from cash or bank: the list, paying (openPay) and taking a payment back. */
const props = defineProps<{ bill: BillDetail; accounts: Account[]; canManage: boolean }>()
const emit = defineEmits<{ changed: [bill: BillDetail] }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const { local, amount } = useBooks()

const payOpen = ref(false)
const payForm = reactive({
  date: today(),
  account_id: null as string | null,
  amount: '',
  reference: '',
  exchange_rate: '1',
  duplicate_reason: '',
  /** For an older bill kept without a branch: the branch that pays it, which it then belongs to. */
  branch_id: '',
})
const { branches, load: loadBranches } = useBookingBranch()
const { rateOf } = useCurrencies()
const foreign = computed(() => (props.bill.currency ?? 'SAR') !== 'SAR')
const payErrors = ref<Record<string, string>>({})
const paying = ref(false)
function openPay(): void {
  // In another currency, paid at today's rate (changeable).
  Object.assign(payForm, {
    date: today(),
    amount: props.bill.balance,
    reference: '',
    exchange_rate: rateOf(props.bill.currency ?? 'SAR'),
    duplicate_reason: '',
    branch_id: '',
  })
  if (!props.bill.branch_id) void loadBranches().catch(() => undefined)
  payErrors.value = {}
  payOpen.value = true
}
async function pay(): Promise<void> {
  if (!payForm.account_id) {
    payErrors.value = { account_id: t('accounting.pick_account') }
    return
  }
  paying.value = true
  payErrors.value = {}
  try {
    emit(
      'changed',
      await accountingApi.payBill(props.bill.id, {
        date: payForm.date,
        account_id: payForm.account_id,
        amount: Number(payForm.amount),
        reference: payForm.reference || null,
        exchange_rate: foreign.value ? payForm.exchange_rate : null,
        duplicate_reason: payForm.duplicate_reason || null,
        branch_id: props.bill.branch_id ? null : payForm.branch_id || null,
      }),
    )
    toast.success(t('accounting.bills.paid_toast'))
    payOpen.value = false
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) payErrors.value = fields
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    paying.value = false
  }
}
async function unpay(paymentId: string): Promise<void> {
  if (!(await ask.confirm(t('accounting.bills.unpay_confirm')))) return
  try {
    emit('changed', await accountingApi.unpayBill(props.bill.id, paymentId))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

defineExpose({ openPay })
</script>

<template>
  <AppCard v-if="bill.payments.length" :title="t('accounting.bills.payments')" :padded="false">
    <table class="w-full text-sm">
      <tbody class="divide-y divide-line">
        <tr v-for="p in bill.payments" :key="p.id">
          <td class="px-4 py-2.5">{{ format.date(p.date) }}</td>
          <td class="px-4 py-2.5">{{ local(p.account.name_en, p.account.name_ar) }}</td>
          <td class="px-4 py-2.5 font-mono text-xs">{{ p.reference || '' }}</td>
          <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(p.amount) }}</td>
          <td class="w-10 pe-2">
            <button
              v-if="canManage"
              type="button"
              class="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
              :title="t('common.delete')"
              @click="unpay(p.id)"
            >
              <Trash2 class="size-4" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </AppCard>

  <AppDialog v-model:open="payOpen" :title="t('accounting.bills.pay')">
    <div class="grid gap-4">
      <label class="grid gap-1.5">
        <span class="text-sm font-medium text-ink-soft">{{ t('accounting.bills.pay_from') }}</span>
        <AccountSelect v-model="payForm.account_id" :accounts="accounts" :types="['asset']" :invalid="!!payErrors.account_id" />
        <span v-if="payErrors.account_id" class="text-xs text-danger">{{ payErrors.account_id }}</span>
      </label>
      <AppSelect
        v-if="!bill.branch_id"
        v-model="payForm.branch_id"
        :label="t('purchasing.payments.paying_branch')"
        :hint="t('accounting.bills.paying_branch_hint')"
        :options="[
          { value: '', label: t('purchasing.payments.choose_branch') },
          ...branches.map((b) => ({ value: b.id, label: local(b.name_en, b.name_ar) })),
        ]"
        :error="payErrors.branch_id"
        required
      />
      <AppInput
        v-model="payForm.amount"
        type="number"
        :label="foreign ? `${t('accounting.amount')} (${bill.currency})` : t('accounting.amount')"
        :error="payErrors.amount"
        dir="ltr"
      />
      <AppInput
        v-if="foreign"
        v-model="payForm.exchange_rate"
        type="number"
        step="0.00000001"
        :label="t('currency.rate_label', { code: bill.currency })"
        :error="payErrors.exchange_rate"
        dir="ltr"
      />
      <AppInput
        v-model="payForm.date"
        type="date"
        :min="bill.bill_date"
        :max="today()"
        :label="t('accounting.date')"
        :error="payErrors.date"
      />
      <AppInput v-model="payForm.reference" :label="t('accounting.bills.pay_reference')" :error="payErrors.reference" />
      <DuplicateReason v-model="payForm.duplicate_reason" :error="payErrors.duplicate_reason" />
    </div>
    <template #footer>
      <AppButton @click="payOpen = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="paying" @click="pay">{{ t('accounting.bills.pay') }}</AppButton>
    </template>
  </AppDialog>
</template>
