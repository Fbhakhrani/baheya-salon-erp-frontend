<script setup lang="ts">
import { Printer, RotateCcw } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { posApi } from '@/modules/pos/api'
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
const refundTo = ref<'original' | 'cash' | 'wallet'>('original')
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

async function load(): Promise<void> {
  invoice.value = await posApi.invoice(props.id)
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
    const note = await posApi.refund(props.id, reason.value, refundTo.value, everything ? undefined : chosen.value)
    toast.success(t('pos.refunded_as', { code: note.code }))
    refunding.value = false
    await router.push({ name: 'invoice', params: { id: note.id } })
  } catch (e) {
    const invalid = validationErrors(e)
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
          v-if="invoice && invoice.type === 'invoice' && !invoice.refunded_at && session.can('sales.refund')"
          variant="danger"
          :icon="RotateCcw"
          @click="startRefund"
          >{{ t('pos.refund') }}</AppButton
        >
        <AppButton variant="primary" :icon="Printer" @click="print">{{ t('pos.print') }}</AppButton>
      </template>
    </PageHeader>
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
          v-for="option in ['original', 'cash', 'wallet'] as const"
          :key="option"
          class="mb-1.5 flex cursor-pointer items-center gap-2 text-sm"
        >
          <input
            v-model="refundTo"
            type="radio"
            :value="option"
            class="accent-primary"
            :disabled="option === 'wallet' && !invoice?.client"
          />
          {{ t(`pos.refund_options.${option}`) }}
        </label>
      </fieldset>
      <p v-if="error" class="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ error }}</p>
      <template #footer>
        <AppButton @click="refunding = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="danger" :loading="saving" :disabled="!reason.trim()" @click="refund">{{ t('pos.refund') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
