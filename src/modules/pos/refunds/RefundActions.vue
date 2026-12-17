<script setup lang="ts">
import { Check, Landmark, Send, Undo2, X } from 'lucide-vue-next'
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import BankFields from './BankFields.vue'
import { AUTOMATIC, PROVIDERS, refundsApi, type BankDetails, type RefundRequest } from '../refundsApi'
import type { Invoice } from '@/types/api'

/**
 * What can be done with a refund request: approve or reject it; pay cash back from the till;
 * for the Accounts team, record the refund made through the provider or by bank transfer; send a
 * cash refund to the Accounts team when the branch has no cash; cancel it.
 */
const props = defineProps<{ request: RefundRequest; size?: 'sm' | 'md' }>()
const emit = defineEmits<{ changed: [request: RefundRequest | null]; paid: [note: Invoice] }>()
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const busy = ref(false)

async function act(fn: () => Promise<void>): Promise<boolean> {
  busy.value = true
  try {
    await fn()
    return true
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
    return false
  } finally {
    busy.value = false
  }
}

const approve = () =>
  act(async () => {
    emit('changed', await refundsApi.decide(props.request.id, 'approve'))
    toast.success(t(props.request.route === 'accounts' ? 'refunds.approved_accounts_toast' : 'refunds.approved_toast'))
  })

// ---------- Reject ----------
const rejecting = ref(false)
const rejectNote = ref('')
function openReject(): void {
  rejectNote.value = ''
  rejecting.value = true
}
const reject = async () => {
  if (
    await act(async () => {
      emit('changed', await refundsApi.decide(props.request.id, 'reject', rejectNote.value.trim()))
      toast.success(t('refunds.rejected_toast'))
    })
  )
    rejecting.value = false
}

// ---------- Pay back: cash at the till, or the Accounts team's refund ----------
const paying = ref(false)
const references = reactive<Record<string, string>>({})
/** The ways it was paid that the Accounts team pays back, with how. */
const payoutParts = computed(() =>
  (props.request.refund_to === 'wallet' ? [] : (props.request.parts ?? []))
    .filter((p) => !AUTOMATIC.includes(p.method))
    .map((p) => ({ ...p, through: PROVIDERS.includes(p.method) ? p.method : 'bank_transfer' })),
)
function payBack(): void {
  if (props.request.route === 'accounts') {
    for (const p of payoutParts.value) references[p.method] = ''
    paying.value = true
    return
  }
  void act(async () => {
    const done = await refundsApi.complete(props.request.id)
    toast.success(t('pos.refunded_as', { code: done.credit_note.code }))
    emit('paid', done.credit_note)
  })
}
const recordPayout = async () => {
  if (
    await act(async () => {
      const done = await refundsApi.complete(props.request.id, { ...references })
      toast.success(t('pos.refunded_as', { code: done.credit_note.code }))
      emit('paid', done.credit_note)
    })
  )
    paying.value = false
}
const payoutReady = computed(() => payoutParts.value.every((p) => (references[p.method] ?? '').trim() !== ''))

// ---------- No cash at the branch ----------
const sending = ref(false)
const bank = ref<BankDetails>({ bank_name: '', account_holder: '', iban: '', account_number: '' })
const bankErrors = ref<Record<string, string>>({})
function openSend(): void {
  bank.value = { bank_name: '', account_holder: '', iban: '', account_number: '' }
  bankErrors.value = {}
  sending.value = true
}
async function send(): Promise<void> {
  busy.value = true
  bankErrors.value = {}
  try {
    emit('changed', await refundsApi.toAccounts(props.request.id, bank.value))
    toast.success(t('refunds.sent_accounts_toast'))
    sending.value = false
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) bankErrors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
    else toast.error(errorMessage(e, t('common.something_wrong')))
  } finally {
    busy.value = false
  }
}

const cancel = () =>
  act(async () => {
    emit('changed', await refundsApi.cancel(props.request.id))
    toast.success(t('refunds.cancelled_toast'))
  })
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <template v-if="request.can_decide">
      <AppButton size="sm" variant="primary" :icon="Check" :loading="busy" @click="approve">{{ t('refunds.approve') }}</AppButton>
      <AppButton size="sm" :icon="X" :disabled="busy" @click="openReject">{{ t('refunds.reject') }}</AppButton>
    </template>
    <AppButton
      v-if="request.can_complete"
      size="sm"
      variant="danger"
      :icon="request.route === 'accounts' ? Landmark : Undo2"
      :loading="busy"
      @click="payBack"
      >{{
        request.route === 'accounts' ? t('refunds.record_refund') : t('refunds.pay_back', { amount: format.money(request.amount) })
      }}</AppButton
    >
    <AppButton v-if="request.can_send_to_accounts" size="sm" :icon="Send" :disabled="busy" @click="openSend">{{
      t('refunds.no_cash')
    }}</AppButton>
    <AppButton v-if="request.can_cancel" size="sm" variant="ghost" :disabled="busy" @click="cancel">{{ t('refunds.cancel') }}</AppButton>

    <AppDialog v-model:open="rejecting" :title="t('refunds.reject_title')" size="md">
      <label class="grid gap-1 text-sm">
        <span class="text-xs font-medium text-ink-soft">{{ t('refunds.reject_reason') }} *</span>
        <textarea v-model="rejectNote" rows="3" maxlength="500" class="rounded-lg border border-line px-3 py-2" />
      </label>
      <template #footer>
        <AppButton @click="rejecting = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="danger" :loading="busy" :disabled="!rejectNote.trim()" @click="reject">{{ t('refunds.reject') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="paying" :title="t('refunds.record_title', { code: request.code })" size="md">
      <div class="grid gap-4 text-sm">
        <p class="text-ink-soft">{{ t('refunds.record_intro') }}</p>
        <div v-if="request.iban" class="rounded-lg bg-surface-muted px-3 py-2 text-xs">
          <p class="font-medium text-ink">{{ t('refunds.bank.title') }}</p>
          <p>{{ request.account_holder }} · {{ request.bank_name }}</p>
          <p dir="ltr" class="font-mono">{{ request.iban }} · {{ request.account_number }}</p>
        </div>
        <div v-for="p in payoutParts" :key="p.method" class="grid gap-1">
          <p class="font-medium">
            {{ t(`pos.methods.${p.method}`) }} · <span dir="ltr">{{ format.money(p.amount) }}</span>
            <span class="font-normal text-muted"> → {{ t(`refunds.through.${p.through}`) }}</span>
          </p>
          <AppInput
            v-model="references[p.method]"
            :label="
              t(p.through === 'bank_transfer' ? 'refunds.transfer_reference' : 'refunds.provider_reference', {
                provider: t(`pos.methods.${p.method}`),
              })
            "
            required
            dir="ltr"
            maxlength="120"
          />
        </div>
      </div>
      <template #footer>
        <AppButton @click="paying = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="danger" :loading="busy" :disabled="!payoutReady" @click="recordPayout">{{
          t('refunds.record_refund')
        }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="sending" :title="t('refunds.no_cash_title')" size="md">
      <div class="grid gap-3 text-sm">
        <p class="text-ink-soft">{{ t('refunds.no_cash_intro') }}</p>
        <BankFields v-model="bank" :errors="bankErrors" />
      </div>
      <template #footer>
        <AppButton @click="sending = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :icon="Send" :loading="busy" @click="send">{{ t('refunds.send_accounts') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
