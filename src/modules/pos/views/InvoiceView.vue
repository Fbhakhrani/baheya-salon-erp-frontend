<script setup lang="ts">
import { Printer, RotateCcw } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { posApi } from '@/modules/pos/api'
import { AUTOMATIC, PROVIDERS, refundsApi, type BankDetails, type RefundRequest } from '@/modules/pos/refundsApi'
import BankFields from '@/modules/pos/refunds/BankFields.vue'
import ClientPicker from '@/modules/bookings/components/ClientPicker.vue'
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import { clientsApi } from '@/modules/clients/api'
import RefundActions from '@/modules/pos/refunds/RefundActions.vue'
import InvoiceReceipt from '@/modules/pos/components/InvoiceReceipt.vue'
import ZatcaPanel from '@/modules/zatca/components/ZatcaPanel.vue'
import { useFormat } from '@/composables/useFormat'
import type { Invoice, InvoiceLine } from '@/types/api'

/** One invoice or credit note: print it, or refund it with a credit note. */
const props = defineProps<{ id: string }>()
const { t } = useI18n()
const router = useRouter()
const session = useSession()
const toast = useToast()
const format = useFormat()
const money = (v: number): string => format.money(v)

const invoice = ref<Invoice | null>(null)
const refunding = ref(false)
const reason = ref('')
const refundTo = ref<'original' | 'wallet'>('original')
const saving = ref(false)
/** Quantity to refund, per line id; 0 = not refunded. */
const picked = ref<Record<string, number>>({})

const left = (line: InvoiceLine): number => Number(line.quantity) - Number(line.refunded_quantity ?? 0)
/** Cards, packages, top-ups and sessions paid with them come back whole. */
const whole = (line: InvoiceLine): boolean =>
  ['gift_card', 'package', 'wallet_topup'].includes(line.kind) || !!line.gift_card_item_id || !!line.client_package_item_id
const step = (line: InvoiceLine): number => (line.kind === 'product' && !Number.isInteger(Number(line.quantity)) ? 0.001 : 1)
const refundable = computed(() => (invoice.value?.lines ?? []).filter((l) => left(l) > 0))
const partlyRefunded = computed(() => (invoice.value?.lines ?? []).some((l) => Number(l.refunded_quantity ?? 0) > 0))
const chosen = computed(() =>
  refundable.value.filter((l) => (picked.value[l.id] ?? 0) > 0).map((l) => ({ line_id: l.id, quantity: picked.value[l.id] ?? 0 })),
)
/** An estimate; the credit note works out the exact amount. */
const amount = computed(() =>
  refundable.value.reduce((sum, l) => sum + (Number(l.total) * (picked.value[l.id] ?? 0)) / Number(l.quantity), 0),
)

function startRefund(): void {
  picked.value = Object.fromEntries(refundable.value.map((l) => [l.id, left(l)]))
  reason.value = ''
  error.value = ''
  refundTo.value = 'original'
  noCash.value = false
  walletPick.value = null
  walletNew.value = null
  bank.value = { bank_name: '', account_holder: '', iban: '', account_number: '' }
  bankErrors.value = {}
  refunding.value = true
}

function toggle(line: InvoiceLine, on: boolean): void {
  picked.value[line.id] = on ? left(line) : 0
}

function setQuantity(line: InvoiceLine, value: string): void {
  const n = Math.max(0, Math.min(left(line), Number(value) || 0))
  picked.value[line.id] = n
}
const error = ref('')

// ---------- Refund requests ----------
/**
 * Cash goes back at the branch: a manager refunds it directly, a cashier asks (approved above the
 * limit). Card, Tabby, Tamara, Amazon, STC Pay and bank payments go to the Accounts team, by the
 * same provider or by bank transfer to the client's account.
 */
const canRefund = computed(() => session.can('sales.refund'))
const canAsk = computed(() => session.can('sales.refund_request'))
const isAccounts = computed(() => session.can('sales.refund_accounts'))
const openRequest = ref<RefundRequest | null>(null)
const limit = ref(0)
const noCash = ref(false)
const bank = ref<BankDetails>({ bank_name: '', account_holder: '', iban: '', account_number: '' })
const bankErrors = ref<Record<string, string>>({})

/** The ways the invoice was paid that hand money back (not the wallet or gift cards). */
const paidWith = computed(() => [...new Set((invoice.value?.payments ?? []).map((p) => p.method).filter((m) => !AUTOMATIC.includes(m)))])
const outMethods = computed(() => (refundTo.value === 'wallet' ? [] : paidWith.value))
const toAccounts = computed(() => outMethods.value.some((m) => m !== 'cash') || (noCash.value && outMethods.value.includes('cash')))
const needsBank = computed(() => toAccounts.value && outMethods.value.some((m) => ['card', 'bank_transfer', 'cash'].includes(m)))
/** Cash the branch doesn't have: always a request to the Accounts team, whoever starts it. */
const cashMissing = computed(() => noCash.value && outMethods.value.includes('cash'))
/**
 * Refunded straight away only when cash goes back from the branch till and the user may refund.
 * Card, provider and bank refunds, and cash the branch doesn't have, always become a request for
 * the Accounts team, whoever starts it (the owner and the Accounts team included).
 */
const direct = computed(() => !cashMissing.value && !toAccounts.value && canRefund.value)
const through = (m: string): string => (m === 'cash' && !noCash.value ? 'till' : PROVIDERS.includes(m) ? m : 'bank_transfer')

// ---------- To a wallet: a walk-in's refund goes to the client the cashier picks (or adds) ----------
const walletPick = ref<PickedClient | null>(null)
const walletNew = ref<NewClient | null>(null)
const needsWalletClient = computed(() => refundTo.value === 'wallet' && !invoice.value?.client)
const walletReady = computed(
  () => !needsWalletClient.value || !!walletPick.value || (!!walletNew.value?.first_name?.trim() && !!walletNew.value?.mobile?.trim()),
)
async function walletClient(): Promise<string | null> {
  if (!needsWalletClient.value) return null
  if (walletPick.value) return walletPick.value.id
  if (walletNew.value) {
    const created = await clientsApi.create({
      first_name: walletNew.value.first_name,
      last_name: walletNew.value.last_name,
      mobile: walletNew.value.mobile,
    })
    walletPick.value = created
    walletNew.value = null
    return created.id
  }
  return null
}

async function loadRequest(): Promise<void> {
  if (invoice.value?.type !== 'invoice' || !(canRefund.value || canAsk.value || isAccounts.value)) return
  const list = await refundsApi.list({ invoice_id: props.id, status: 'open' })
  openRequest.value = list.data[0] ?? null
  limit.value = Number(list.limit)
}
async function onChanged(request: RefundRequest | null): Promise<void> {
  if (request && ['pending', 'approved'].includes(request.status)) openRequest.value = request
  else await loadRequest()
}
const onPaid = (note: Invoice) => router.push({ name: 'invoice', params: { id: note.id } })

async function load(): Promise<void> {
  invoice.value = await posApi.invoice(props.id)
  await loadRequest()
}
onMounted(load)

function print(): void {
  window.open(router.resolve({ name: 'invoice.print', params: { id: props.id } }).href, '_blank', 'width=420,height=720')
}

async function refund(): Promise<void> {
  saving.value = true
  error.value = ''
  try {
    if (chosen.value.length === 0) {
      error.value = t('pos.refund_none')
      return
    }
    const everything = chosen.value.length === refundable.value.length && refundable.value.every((l) => picked.value[l.id] === left(l))
    const lines = everything ? undefined : chosen.value
    if (!direct.value) {
      // Asked for: at the branch refunded at once up to the limit; otherwise approved first.
      bankErrors.value = {}
      const clientId = await walletClient()
      const asked = await refundsApi.ask(props.id, reason.value, refundTo.value, lines, {
        client_id: clientId,
        no_cash: noCash.value,
        ...(needsBank.value ? bank.value : {}),
      })
      refunding.value = false
      if (asked.credit_note) {
        toast.success(t('pos.refunded_as', { code: asked.credit_note.code }))
        await router.push({ name: 'invoice', params: { id: asked.credit_note.id } })
      } else {
        toast.success(t('refunds.sent_toast', { code: asked.request.code }))
        openRequest.value = asked.request
      }
      return
    }
    const note = await posApi.refund(props.id, reason.value, refundTo.value, lines, await walletClient())
    toast.success(t('pos.refunded_as', { code: note.code }))
    refunding.value = false
    await router.push({ name: 'invoice', params: { id: note.id } })
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) bankErrors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
    error.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader
      :title="invoice?.code ?? t('pos.invoice')"
      :subtitle="
        invoice?.type === 'credit_note'
          ? t('pos.credit_note')
          : partlyRefunded && !invoice?.refunded_at
            ? t('pos.partly_refunded')
            : undefined
      "
    >
      <template #actions>
        <AppButton :to="{ name: 'invoices' }">{{ t('common.back') }}</AppButton>
        <AppButton v-for="note in invoice?.credit_notes ?? []" :key="note.id" :to="{ name: 'invoice', params: { id: note.id } }">{{
          note.code
        }}</AppButton>
        <AppButton v-if="invoice?.original" :to="{ name: 'invoice', params: { id: invoice.original.id } }">{{
          invoice.original.code
        }}</AppButton>
        <AppButton
          v-if="invoice && invoice.type === 'invoice' && !invoice.refunded_at && !openRequest && (canRefund || canAsk || isAccounts)"
          variant="danger"
          :icon="RotateCcw"
          @click="startRefund"
          >{{ direct ? t('pos.refund') : t('refunds.ask') }}</AppButton
        >
        <AppButton variant="primary" :icon="Printer" @click="print">{{ t('pos.print') }}</AppButton>
      </template>
    </PageHeader>
    <div
      v-if="openRequest"
      class="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-(--radius-card) border px-4 py-3 text-sm"
      :class="openRequest.status === 'approved' ? 'border-success/40 bg-success-soft' : 'border-warning/40 bg-warning-soft'"
      role="status"
    >
      <div class="min-w-0">
        <p class="font-medium text-ink">
          <AppBadge :tone="openRequest.status === 'approved' ? 'success' : 'warning'" class="me-1">{{
            t(`refunds.statuses.${openRequest.status}`)
          }}</AppBadge>
          {{ t('refunds.banner', { code: openRequest.code, amount: format.money(openRequest.amount) }) }}
        </p>
        <p class="mt-0.5 text-xs text-ink-soft">
          “{{ openRequest.reason }}” · {{ t('refunds.asked_by', { name: openRequest.requested_by }) }}
          <template v-if="openRequest.decided_by"> · {{ t('refunds.approved_by', { name: openRequest.decided_by }) }}</template>
          · {{ t(`pos.refund_options.${openRequest.refund_to}`) }}
        </p>
        <p class="mt-0.5 text-xs text-ink-soft">
          <AppBadge :tone="openRequest.route === 'accounts' ? 'info' : 'neutral'" class="me-1">{{
            t(`refunds.routes.${openRequest.route}`)
          }}</AppBadge>
          <template v-for="(p, n) in openRequest.parts ?? []" :key="p.method"
            >{{ n ? ' · ' : '' }}{{ t(`pos.methods.${p.method}`) }} {{ format.money(p.amount) }}</template
          >
        </p>
        <p v-if="openRequest.status === 'approved' && openRequest.can_complete" class="mt-0.5 text-xs text-ink-soft">
          {{ t('refunds.pay_hint') }}
        </p>
      </div>
      <RefundActions :request="openRequest" @changed="onChanged" @paid="onPaid" />
    </div>
    <div v-if="invoice" class="mx-auto grid max-w-4xl items-start gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <AppCard>
        <InvoiceReceipt :invoice="invoice" />
      </AppCard>
      <ZatcaPanel :key="invoice.id" :invoice-id="invoice.id" :code="invoice.code" />
    </div>

    <AppDialog v-model:open="refunding" :title="t('pos.refund_title', { code: invoice?.code })">
      <p class="mb-4 text-sm text-ink-soft">{{ t('pos.refund_intro') }}</p>
      <ul class="mb-4 divide-y divide-line rounded-lg border border-line">
        <li v-for="line in refundable" :key="line.id" class="flex items-center gap-3 px-3 py-2 text-sm">
          <input
            type="checkbox"
            class="size-4 accent-primary"
            :checked="(picked[line.id] ?? 0) > 0"
            :aria-label="line.name_en"
            @change="toggle(line, ($event.target as HTMLInputElement).checked)"
          />
          <div class="min-w-0 flex-1">
            <div class="truncate font-medium">{{ $i18n.locale === 'ar' && line.name_ar ? line.name_ar : line.name_en }}</div>
            <div class="text-xs text-ink-soft">
              {{ whole(line) ? t('pos.refund_whole') : t('pos.refund_line_left', { left: left(line), quantity: Number(line.quantity) }) }}
            </div>
          </div>
          <input
            v-if="!whole(line) && left(line) > 1"
            type="number"
            class="w-20 rounded-md border border-line bg-surface px-2 py-1 text-end tabular-nums"
            :min="0"
            :max="left(line)"
            :step="step(line)"
            :value="picked[line.id] ?? 0"
            :aria-label="t('pos.qty')"
            @input="setQuantity(line, ($event.target as HTMLInputElement).value)"
          />
          <span class="w-24 text-end tabular-nums">{{ money((Number(line.total) * (picked[line.id] ?? 0)) / Number(line.quantity)) }}</span>
        </li>
      </ul>
      <div class="mb-4 flex justify-between text-sm font-semibold">
        <span>{{ t('pos.refund_amount') }}</span>
        <span class="tabular-nums">{{ money(amount) }}</span>
      </div>
      <AppInput v-model="reason" :label="t('pos.refund_reason')" required />
      <fieldset class="mt-4">
        <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('pos.refund_to') }}</legend>
        <label
          v-for="option in ['original', 'wallet'] as const"
          :key="option"
          class="mb-1.5 flex cursor-pointer items-center gap-2 text-sm"
        >
          <input v-model="refundTo" type="radio" :value="option" class="accent-primary" />
          {{ t(`pos.refund_options.${option}`) }}
        </label>
      </fieldset>
      <div v-if="needsWalletClient" class="mt-3 grid gap-2">
        <p class="text-xs text-ink-soft">{{ t('refunds.wallet_client') }}</p>
        <ClientPicker v-model:client="walletPick" v-model:new-client="walletNew" />
      </div>
      <div v-if="outMethods.length" class="mt-4 rounded-lg border border-line p-3 text-sm">
        <p class="mb-1.5 font-medium text-ink-soft">{{ t('refunds.how_back') }}</p>
        <ul class="space-y-1">
          <li v-for="m in outMethods" :key="m" class="flex justify-between gap-3">
            <span>{{ t(`pos.methods.${m}`) }}</span>
            <span class="text-ink-soft">{{ t(`refunds.through.${through(m)}`) }}</span>
          </li>
        </ul>
        <label v-if="outMethods.includes('cash')" class="mt-2 flex items-center gap-2 text-xs">
          <input v-model="noCash" type="checkbox" class="size-4 accent-primary" />
          {{ t('refunds.no_cash_check') }}
        </label>
        <p v-if="toAccounts" class="mt-2 text-xs text-info">{{ t('refunds.goes_to_accounts') }}</p>
      </div>
      <BankFields v-if="needsBank && !direct" v-model="bank" :errors="bankErrors" class="mt-4" />
      <p v-if="!direct && !toAccounts" class="mt-3 rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
        {{
          amount <= limit
            ? t('refunds.within_limit', { limit: format.money(limit) })
            : limit > 0
              ? t('refunds.needs_approval', { limit: format.money(limit) })
              : t('refunds.needs_approval_any')
        }}
      </p>
      <p v-if="error" class="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ error }}</p>
      <template #footer>
        <AppButton @click="refunding = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="danger" :loading="saving" :disabled="!reason.trim() || !walletReady" @click="refund">{{
          direct || (!toAccounts && amount <= limit) ? t('pos.refund') : t('refunds.ask')
        }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
