<script setup lang="ts">
import { halalas, sar, total as sumOf } from '@/app/money'
import QRCode from 'qrcode'
import { Banknote, CheckCircle2, CreditCard, Landmark, Smartphone, Trash2, Wallet } from 'lucide-vue-next'
import { computed, ref, watch, type Component } from 'vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useFormat } from '@/composables/useFormat'
import {
  cancelTabby,
  checkTabby,
  openTabbyLinks,
  resendTabby,
  sendTabby,
  tabbyForSale,
  tabbyReady,
  type TillTabby,
} from '@/modules/pos/tabbyApi'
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
  /** For Tabby: the branch, and the client whose mobile gets the link. */
  branchId?: string | null
  clientId?: string | null
  clientMobile?: string | null
  /** The sale's own id (kept while it waits in Unfinished): its Tabby link is found again by it. */
  draftId?: string | null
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
/** Tabby the customer has not paid yet: not money in hand until Tabby confirms it. */
const tabbyWaiting = computed(() =>
  tabbyLive.value ? sar(sumOf(rows.value.filter((r) => r.method === 'tabby' && r.tabby?.status !== 'paid').map((r) => r.amount))) : 0,
)
const paidNow = computed(() => sar(Math.max(0, halalas(paid.value) - halalas(tabbyWaiting.value))))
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
  if (
    tabbyLive.value &&
    rows.value.some((r) => r.method === 'tabby' && Number(r.amount) > 0 && !['sent', 'paid'].includes(r.tabby?.status ?? ''))
  ) {
    return t('pos.tabby.send_first')
  }
  return ''
})

/** Whether this branch's Tabby goes through the system (link to the client's phone). */
const tabbyLive = ref(false)
const tabbyBusy = ref<number | null>(null)
const tabbyError = ref('')
/** The QR code of an open Tabby link, for the client to scan. */
const tabbyQr = ref('')

async function showQr(url: string | null): Promise<void> {
  tabbyQr.value = tabbyQr.value || !url ? '' : await QRCode.toDataURL(url, { margin: 1, width: 220 })
}

async function sendLink(row: PaymentRow, index: number): Promise<void> {
  if (!props.branchId) return
  tabbyBusy.value = index
  tabbyError.value = ''
  try {
    row.tabby = await sendTabby({
      branch_id: props.branchId,
      amount: Number(row.amount),
      phone: row.phone ?? '',
      client_id: props.clientId ?? null,
      draft_id: props.draftId ?? null,
    })
  } catch (e) {
    const invalid = validationErrors(e)
    tabbyError.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    tabbyBusy.value = null
  }
}

async function tabbyAction(row: PaymentRow, index: number, action: 'resend' | 'cancel' | 'check'): Promise<void> {
  if (!row.tabby) return
  tabbyBusy.value = index
  tabbyError.value = ''
  try {
    row.tabby = await (action === 'resend' ? resendTabby : action === 'cancel' ? cancelTabby : checkTabby)(row.tabby.id)
    if (row.tabby.status === 'cancelled' || row.tabby.status === 'expired' || row.tabby.status === 'rejected') {
      if (action === 'cancel') row.tabby = null
    }
  } catch (e) {
    tabbyError.value = errorMessage(e, t('common.something_wrong'))
  } finally {
    tabbyBusy.value = null
  }
}

function removeRow(i: number): void {
  const row = rows.value[i]
  if (row?.tabby?.status === 'sent') void cancelTabby(row.tabby.id).catch(() => undefined)
  rows.value.splice(i, 1)
}

watch(open, (value) => {
  if (!value) {
    // A link still open stays open: sending again for the same mobile and amount picks it up.
    return
  }
  tabbyError.value = ''
  tabbyQr.value = ''
  tabbyLive.value = false
  if (props.branchId)
    tabbyReady(props.branchId)
      .then((r) => (tabbyLive.value = r))
      .catch(() => undefined)
  rows.value = []
  // Gift cards entered in the cart pay first, then the card terminal takes the rest.
  for (const card of props.giftCards ?? []) addGiftCard(card)
  const rest = left()
  if (rest > 0 || !rows.value.length) rows.value.push({ method: 'card', amount: sar(Math.max(0, rest)), reference: '' })
  keepChange.value = false
  if (props.branchId) void restoreTabby(props.branchId, props.draftId ?? null)
})

/** Tabby links already sent at this branch for the amount on the Tabby row, not used on a sale yet. */
const openLinks = ref<TillTabby[]>([])
const tabbyRowAmount = computed(() => {
  const row = rows.value.find((r) => r.method === 'tabby' && !r.tabby)
  return row ? Number(row.amount) : 0
})
watch([tabbyRowAmount, tabbyLive], async ([amount, live]) => {
  openLinks.value = []
  if (!live || !(amount > 0) || !props.branchId) return
  const found = await openTabbyLinks(props.branchId, amount).catch(() => [])
  if (tabbyRowAmount.value === amount) openLinks.value = found
})

/** The cashier picks a link already sent: its status shows, and she can resend it or confirm it. */
function useLink(row: PaymentRow, link: TillTabby): void {
  row.tabby = link
  row.phone = link.phone
  row.amount = Number(link.amount)
  tabbyError.value = ''
}

/** A sale reopened from Unfinished gets back the Tabby link sent for it, and whether she has paid. */
async function restoreTabby(branchId: string, draftId: string | null): Promise<void> {
  const found = draftId ? await tabbyForSale(draftId, branchId).catch(() => null) : null
  if (!found) return openOnTabby(branchId)
  if (!open.value || rows.value.some((r) => r.tabby)) return
  tabbyLive.value = true
  rows.value = rows.value.filter((r) => r.giftCode)
  rows.value.push({ method: 'tabby', amount: Number(found.amount), reference: '', phone: found.phone, tabby: found })
  const rest = left()
  if (rest > 0) rows.value.push({ method: 'card', amount: sar(rest), reference: '' })
}

/**
 * A Tabby link already sent for this amount and not paid into a sale yet: the window opens on
 * Tabby, with the link listed to pick, instead of the usual method.
 */
async function openOnTabby(branchId: string): Promise<void> {
  if (!(await tabbyReady(branchId).catch(() => false))) return
  const gifts = rows.value.filter((r) => r.giftCode)
  const toPay = sar(Math.max(0, halalas(props.total) - sumOf(gifts.map((r) => r.amount))))
  if (!(toPay > 0)) return
  const links = await openTabbyLinks(branchId, toPay).catch(() => [])
  if (!links.length || !open.value || rows.value.some((r) => r.method === 'tabby')) return
  tabbyLive.value = true
  rows.value = [...gifts, { method: 'tabby', amount: toPay, reference: '', phone: '', tabby: null }]
}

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
  else
    rows.value.push({
      method,
      amount: sar(amount),
      reference: '',
      ...(method === 'tabby' ? { phone: '', tabby: null } : {}),
    })
}

/** Quick cash amounts: exact, and the next round notes. */
const quickCash = computed(() => {
  const due = rows.value.length === 1 && rows.value[0]!.method === 'cash' ? props.total : 0
  if (!due) return []
  return [...new Set([due, Math.ceil(due / 50) * 50, Math.ceil(due / 100) * 100, Math.ceil(due / 500) * 500])]
    .filter((v) => v >= due)
    .slice(0, 4)
})

const confirming = ref(false)

/**
 * Confirm payment: a Tabby link still open is checked with Tabby first. The sale goes
 * through only once the client has completed the payment on her phone.
 */
async function pay(): Promise<void> {
  if (problem.value) return
  const open = rows.value.filter((r) => r.method === 'tabby' && r.tabby?.status === 'sent')
  if (open.length) {
    confirming.value = true
    tabbyError.value = ''
    try {
      for (const row of open) row.tabby = await checkTabby(row.tabby!.id)
    } catch (e) {
      tabbyError.value = errorMessage(e, t('common.something_wrong'))
      return
    } finally {
      confirming.value = false
    }
    const notPaid = open.find((r) => r.tabby?.status !== 'paid')
    if (notPaid) {
      tabbyError.value =
        notPaid.tabby?.status === 'sent'
          ? t('pos.tabby.not_paid_yet')
          : (notPaid.tabby?.message ?? t(`pos.tabby.status.${notPaid.tabby?.status}`))
      return
    }
  }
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
            class="flex h-14 flex-col items-center justify-center gap-1 rounded-lg border bg-surface text-xs font-medium text-ink hover:border-primary disabled:opacity-40"
            :class="rows.some((r) => r.method === m.method) ? 'border-2 border-ink' : 'border-line'"
            :aria-pressed="rows.some((r) => r.method === m.method)"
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
              class="h-9 w-28 rounded-lg border border-line px-2 text-sm disabled:bg-surface-muted"
              :disabled="!!row.tabby"
              :aria-label="t('pos.amount')"
            />
            <div v-if="row.method === 'tabby' && tabbyLive" class="order-last basis-full border-t border-line pt-2">
              <form v-if="!row.tabby" class="grid gap-1.5" @submit.prevent="sendLink(row, i)">
                <label :for="`tabby-mobile-${i}`" class="text-xs font-medium text-ink-soft">{{ t('pos.tabby.mobile') }}</label>
                <div class="flex gap-2">
                  <input
                    :id="`tabby-mobile-${i}`"
                    v-model="row.phone"
                    type="tel"
                    inputmode="tel"
                    dir="ltr"
                    autocomplete="off"
                    class="h-10 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm"
                    placeholder="05XXXXXXXX"
                  />
                  <AppButton type="submit" variant="primary" :loading="tabbyBusy === i" :disabled="!row.phone || !(Number(row.amount) > 0)">
                    {{ t('pos.tabby.send') }}
                  </AppButton>
                </div>
                <p class="text-xs text-muted">{{ t('pos.tabby.send_hint') }}</p>
                <div v-if="openLinks.length" class="mt-1 grid gap-1.5 rounded-lg bg-surface-muted p-2">
                  <p class="text-xs font-medium text-ink-soft">{{ t('pos.tabby.already_sent', { amount: format.money(row.amount) }) }}</p>
                  <div v-for="link in openLinks" :key="link.id" class="flex items-center justify-between gap-2 text-sm">
                    <span dir="ltr" class="font-mono">{{ link.phone }}</span>
                    <span :class="link.status === 'paid' ? 'text-success' : 'text-muted'">{{ t(`pos.tabby.link_${link.status}`) }}</span>
                    <AppButton size="sm" @click="useLink(row, link)">{{ t('pos.tabby.use_link') }}</AppButton>
                  </div>
                </div>
              </form>
              <span v-else-if="row.tabby.status === 'paid'" class="flex items-center gap-1 text-sm font-medium text-success">
                <CheckCircle2 class="size-4" /> {{ t('pos.tabby.paid') }}
              </span>
              <span v-else-if="row.tabby.status === 'sent'" class="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                <Smartphone class="size-4 text-muted" />
                <span>{{ t('pos.tabby.waiting', { phone: row.tabby.phone }) }}</span>
                <button v-if="row.tabby.web_url" type="button" class="text-primary hover:underline" @click="showQr(row.tabby.web_url)">
                  {{ t('pos.tabby.qr') }}
                </button>
                <button
                  type="button"
                  class="text-primary hover:underline disabled:opacity-50"
                  :disabled="tabbyBusy === i"
                  @click="tabbyAction(row, i, 'resend')"
                >
                  {{ t('pos.tabby.resend') }}
                </button>
                <button
                  type="button"
                  class="text-danger hover:underline disabled:opacity-50"
                  :disabled="tabbyBusy === i"
                  @click="tabbyAction(row, i, 'cancel')"
                >
                  {{ t('pos.tabby.cancel') }}
                </button>
              </span>
              <span v-else class="flex flex-wrap items-center gap-2 text-sm text-danger">
                {{ row.tabby.message || t(`pos.tabby.status.${row.tabby.status}`) }}
                <button type="button" class="text-primary hover:underline" @click="row.tabby = null">{{ t('pos.tabby.try_again') }}</button>
              </span>
            </div>
            <input
              v-else-if="(needsReference(row.method) || row.method === 'card') && !row.giftCode"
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
              :disabled="row.tabby?.status === 'paid'"
              @click="removeRow(i)"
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
          <span class="text-muted">{{ t('pos.paid') }}</span><span>{{ format.money(paidNow) }}</span>
        </div>
        <div v-if="tabbyWaiting > 0" class="flex justify-between text-warning">
          <span>{{ t('pos.tabby.waiting_total') }}</span><span class="font-semibold">{{ format.money(tabbyWaiting) }}</span>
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
    <div
      v-if="tabbyQr && rows.some((r) => r.tabby?.status === 'sent')"
      class="mt-4 flex items-center gap-4 rounded-lg border border-line p-3"
    >
      <img :src="tabbyQr" alt="" class="size-40" />
      <p class="text-sm text-ink-soft">{{ t('pos.tabby.qr_hint') }}</p>
    </div>
    <p v-if="tabbyError" class="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ tabbyError }}</p>
    <p
      v-if="(problem && problem !== t('pos.tabby.send_first')) || error"
      class="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
      role="alert"
    >
      {{ error || problem }}
    </p>

    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" size="lg" :loading="saving || confirming" :disabled="!!problem" @click="pay">{{
        t('pos.confirm_payment')
      }}</AppButton>
    </template>
  </AppDialog>
</template>
