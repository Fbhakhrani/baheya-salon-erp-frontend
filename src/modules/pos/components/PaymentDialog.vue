<script setup lang="ts">
import { halalas, sar, total as sumOf } from '@/app/money'
import { Banknote, CreditCard, Landmark, Smartphone, Trash2, Wallet } from 'lucide-vue-next'
import { computed, ref, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useFormat } from '@/composables/useFormat'
import type { PaymentRow } from '@/modules/pos/types'
import type { PaymentMethod } from '@/types/api'

/**
 * Takes payment for the cart: one method or several (cash and card, part from the wallet…).
 * Cash may be more than due: the change is given back or kept in the client's wallet.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  total: number
  walletBalance: number | null
  saving: boolean
  error: string
  /** Amount gift cards entered in the cart. */
  giftCards?: { code: string; balance: number }[]
}>()
const emit = defineEmits<{ pay: [payments: PaymentRow[], keepChange: boolean] }>()

const { t } = useI18n()
const format = useFormat()
const rows = ref<PaymentRow[]>([])
const keepChange = ref(false)

const methods: { method: PaymentMethod; icon: Component }[] = [
  { method: 'cash', icon: Banknote },
  { method: 'card', icon: CreditCard },
  { method: 'stc_pay', icon: Smartphone },
  { method: 'tabby', icon: CreditCard },
  { method: 'tamara', icon: CreditCard },
  { method: 'amazon', icon: CreditCard },
  { method: 'bank_transfer', icon: Landmark },
  { method: 'wallet', icon: Wallet },
]
const needsReference = (m: PaymentMethod) => ['bank_transfer', 'stc_pay', 'tabby', 'tamara', 'amazon'].includes(m)

/** Worked in halalas, so the amounts add up exactly; shown and sent in SAR. */
const due = computed(() => halalas(props.total))
const paid = computed(() => sar(sumOf(rows.value.map((r) => r.amount))))
const remaining = computed(() => sar(Math.max(0, due.value - halalas(paid.value))))
const change = computed(() => sar(Math.max(0, halalas(paid.value) - due.value)))
const cash = computed(() => sar(sumOf(rows.value.filter((r) => r.method === 'cash').map((r) => r.amount))))
/** What is still due, in halalas (negative when overpaid). */
const left = () => due.value - halalas(paid.value)
const problem = computed(() => {
  if (remaining.value > 0) return t('pos.still_to_pay', { amount: format.money(remaining.value) })
  if (change.value > cash.value) return t('pos.only_cash_over')
  const fromWallet = sumOf(rows.value.filter((r) => r.method === 'wallet').map((r) => r.amount))
  if (fromWallet > 0 && (props.walletBalance === null || fromWallet > halalas(props.walletBalance))) return t('pos.wallet_short')
  const overCard = rows.value.find(
    (r) => r.giftCode && halalas(r.amount) > halalas(props.giftCards?.find((c) => c.code === r.giftCode)?.balance ?? 0),
  )
  if (overCard) return t('gift.card_short', { code: overCard.giftCode })
  return ''
})

watch(open, (value) => {
  if (!value) return
  rows.value = []
  // Gift cards entered in the cart pay first, then the card terminal takes the rest.
  for (const card of props.giftCards ?? []) addGiftCard(card)
  const rest = left()
  if (rest > 0 || !rows.value.length) rows.value.push({ method: 'card', amount: sar(Math.max(0, rest)), reference: '' })
  keepChange.value = false
})

function addGiftCard(card: { code: string; balance: number }): void {
  if (rows.value.some((r) => r.giftCode === card.code)) return
  const amount = sar(Math.min(halalas(card.balance), Math.max(0, left())))
  if (amount > 0) rows.value.push({ method: 'gift_card', amount, reference: '', giftCode: card.code })
}

function addMethod(method: PaymentMethod): void {
  const empty =
    rows.value.length === 1 && rows.value[0]!.method !== method && remaining.value === 0 && rows.value[0]!.amount === props.total
  if (empty) rows.value = []
  let amount = Math.max(0, left())
  if (method === 'wallet' && props.walletBalance !== null) amount = Math.min(amount, halalas(props.walletBalance))
  // One row per method: choosing it again adds what is still due to it.
  const existing = rows.value.find((r) => r.method === method)
  if (existing) existing.amount = sar(halalas(existing.amount) + amount)
  else rows.value.push({ method, amount: sar(amount), reference: '' })
}

/** Quick cash amounts: exact, and the next round notes. */
const quickCash = computed(() => {
  const due = rows.value.length === 1 && rows.value[0]!.method === 'cash' ? props.total : 0
  if (!due) return []
  return [...new Set([due, Math.ceil(due / 50) * 50, Math.ceil(due / 100) * 100, Math.ceil(due / 500) * 500])]
    .filter((v) => v >= due)
    .slice(0, 4)
})

function pay(): void {
  if (problem.value) return
  emit(
    'pay',
    rows.value.filter((r) => Number(r.amount) > 0),
    keepChange.value && change.value > 0,
  )
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('pos.take_payment')" size="lg">
    <div class="grid gap-5 md:grid-cols-[1fr_15rem]">
      <div>
        <p class="mb-2 text-sm font-medium text-ink-soft">{{ t('pos.add_method') }}</p>
        <div class="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            v-for="m in methods"
            :key="m.method"
            type="button"
            class="flex h-14 flex-col items-center justify-center gap-1 rounded-lg border border-line bg-surface text-xs font-medium text-ink hover:border-primary disabled:opacity-40"
            :disabled="m.method === 'wallet' && !walletBalance"
            @click="addMethod(m.method)"
          >
            <component :is="m.icon" class="size-4" />
            {{ t(`pos.methods.${m.method}`) }}
          </button>
        </div>

        <ul class="flex flex-col gap-2">
          <li v-for="(row, i) in rows" :key="i" class="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2">
            <span class="w-24 text-sm font-medium">
              {{ t(`pos.methods.${row.method}`) }}
              <span v-if="row.giftCode" class="block font-mono text-[11px] text-muted" dir="ltr">{{ row.giftCode }}</span>
            </span>
            <input
              v-model.number="row.amount"
              type="number"
              min="0"
              step="0.01"
              dir="ltr"
              class="h-9 w-28 rounded-lg border border-line px-2 text-sm"
              :aria-label="t('pos.amount')"
            />
            <input
              v-if="(needsReference(row.method) || row.method === 'card') && !row.giftCode"
              v-model="row.reference"
              dir="ltr"
              class="h-9 min-w-0 flex-1 rounded-lg border border-line px-2 text-sm"
              :placeholder="t('pos.reference')"
              :aria-label="t('pos.reference')"
            />
            <button
              type="button"
              class="ms-auto grid size-8 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
              :aria-label="t('common.delete')"
              @click="rows.splice(i, 1)"
            >
              <Trash2 class="size-4" />
            </button>
          </li>
        </ul>
        <div v-if="quickCash.length" class="mt-3 flex flex-wrap gap-2">
          <button
            v-for="v in quickCash"
            :key="v"
            type="button"
            class="rounded-full border border-line px-3 py-1 text-sm hover:border-primary"
            @click="rows[0]!.amount = v"
          >
            {{ format.money(v) }}
          </button>
        </div>
        <div v-if="giftCards?.length" class="mt-3 flex flex-wrap gap-2">
          <button
            v-for="card in giftCards"
            :key="card.code"
            type="button"
            class="rounded-full border border-brand/40 px-3 py-1 font-mono text-xs hover:border-brand"
            dir="ltr"
            @click="addGiftCard(card)"
          >
            {{ card.code }} · {{ format.money(card.balance) }}
          </button>
        </div>
        <p v-if="walletBalance !== null" class="mt-3 text-xs text-muted">
          {{ t('pos.wallet_balance', { amount: format.money(walletBalance) }) }}
        </p>
      </div>

      <div class="flex flex-col gap-2 rounded-lg bg-surface-muted p-4 text-sm">
        <div class="flex justify-between">
          <span class="text-muted">{{ t('pos.total') }}</span><span class="text-lg font-bold">{{ format.money(total) }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-muted">{{ t('pos.paid') }}</span><span>{{ format.money(paid) }}</span>
        </div>
        <div v-if="remaining > 0" class="flex justify-between text-danger">
          <span>{{ t('pos.remaining') }}</span><span class="font-semibold">{{ format.money(remaining) }}</span>
        </div>
        <div v-if="change > 0" class="flex justify-between text-success">
          <span>{{ t('pos.change') }}</span><span class="text-lg font-semibold">{{ format.money(change) }}</span>
        </div>
        <AppCheckbox v-if="change > 0 && walletBalance !== null" v-model="keepChange" class="mt-2" :label="t('pos.keep_change')" />
      </div>
    </div>
    <p v-if="problem || error" class="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ error || problem }}</p>

    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" size="lg" :loading="saving" :disabled="!!problem" @click="pay">{{ t('pos.confirm_payment') }}</AppButton>
    </template>
  </AppDialog>
</template>
