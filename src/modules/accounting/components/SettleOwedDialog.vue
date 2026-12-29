<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { accountingApi, type BranchOwed, type MoneyAccount } from '../api'
import { fieldErrors, today, useBooks } from '../shared'

const open = defineModel<boolean>('open', { required: true })
/**
 * Settles what one branch owes another in the books (Inter-branch balances, 1270), up to that
 * amount: the money sent from the paying branch's bank to the other's.
 */
const props = defineProps<{ owed: BranchOwed | null; accounts: MoneyAccount[]; branchName: (id: string) => string }>()
const emit = defineEmits<{ settled: [] }>()

const { t } = useI18n()
const toast = useToast()
const { local, amount } = useBooks()

const form = reactive({ amount: '', date: today(), from_account_id: '', to_account_id: '', reference: '', notes: '' })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

watch(open, (shown) => {
  if (!shown || !props.owed) return
  const bank = props.accounts.find((a) => a.key === 'bank')?.id ?? ''
  Object.assign(form, { amount: props.owed.net, date: today(), from_account_id: bank, to_account_id: bank, reference: '', notes: '' })
  errors.value = {}
})

async function save(): Promise<void> {
  if (!props.owed) return
  saving.value = true
  errors.value = {}
  try {
    const s = await accountingApi.settleOwed({
      payer_branch_id: props.owed.payer,
      payee_branch_id: props.owed.payee,
      amount: String(form.amount ?? '').trim(),
      date: form.date,
      from_account_id: form.from_account_id,
      to_account_id: form.to_account_id,
      reference: form.reference.trim() || null,
      notes: form.notes.trim() || null,
    })
    toast.success(t('branch_settlements.recorded', { code: s.code }))
    open.value = false
    emit('settled')
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) errors.value = fields
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('branch_settlements.settle_owed')" size="lg">
    <template v-if="owed">
      <p class="mb-4 text-sm text-ink-soft">
        {{
          t('branch_settlements.settle_owed_hint', { from: branchName(owed.payer), to: branchName(owed.payee), amount: amount(owed.net) })
        }}
      </p>
      <form id="settle-owed-form" class="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" @submit.prevent="save">
        <AppInput
          v-model="form.amount"
          type="number"
          step="0.01"
          min="0.01"
          :max="owed.net"
          dir="ltr"
          :label="t('branch_settlements.amount_sent')"
          :error="errors.amount"
          required
        />
        <AppInput v-model="form.date" type="date" :max="today()" :label="t('accounting.date')" :error="errors.date" required />
        <label class="grid gap-1.5">
          <span class="text-sm font-medium text-ink-soft">{{ t('branch_settlements.from_bank', { branch: branchName(owed.payer) }) }}</span>
          <select
            v-model="form.from_account_id"
            class="h-10 w-full min-w-0 truncate rounded-lg border bg-surface px-3 text-sm"
            :class="errors.from_account_id ? 'border-danger' : 'border-line'"
            required
          >
            <option value="">{{ t('accounting.pick_account') }}</option>
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.code }} · {{ local(a.name_en, a.name_ar) }}</option>
          </select>
          <span v-if="errors.from_account_id" class="text-xs text-danger">{{ errors.from_account_id }}</span>
        </label>
        <label class="grid gap-1.5">
          <span class="text-sm font-medium text-ink-soft">{{ t('branch_settlements.to_bank', { branch: branchName(owed.payee) }) }}</span>
          <select
            v-model="form.to_account_id"
            class="h-10 w-full min-w-0 truncate rounded-lg border bg-surface px-3 text-sm"
            :class="errors.to_account_id ? 'border-danger' : 'border-line'"
            required
          >
            <option value="">{{ t('accounting.pick_account') }}</option>
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.code }} · {{ local(a.name_en, a.name_ar) }}</option>
          </select>
          <span v-if="errors.to_account_id" class="text-xs text-danger">{{ errors.to_account_id }}</span>
        </label>
        <AppInput
          v-model="form.reference"
          :label="t('branch_settlements.reference')"
          :hint="t('branch_settlements.reference_hint')"
          :error="errors.reference"
          dir="ltr"
        />
        <AppTextarea v-model="form.notes" :label="t('accounting.transfers.notes')" :error="errors.notes" class="sm:col-span-2" />
      </form>
    </template>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="settle-owed-form" :loading="saving">{{ t('branch_settlements.record') }}</AppButton>
    </template>
  </AppDialog>
</template>
