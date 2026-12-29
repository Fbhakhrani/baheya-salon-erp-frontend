<script setup lang="ts">
import DuplicateReason from '../components/DuplicateReason.vue'
import CurrencyPicker from '@/modules/accounting/currency/CurrencyPicker.vue'
import { halalas as cents, money2, text } from '@/app/money'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { today, useBooks } from '@/modules/accounting/shared'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { purchasingApi, type OpenItems, type PayAccount, type PaymentRequest } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import SupplierSelect from '../components/SupplierSelect.vue'
import { formErrors } from '../shared'

/**
 * Paying a supplier: one payment set against as many of their open bills as it covers. What is
 * left over stays as an advance. Opened from an approved payment request, it is filled from it.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const { local, amount } = useBooks()

const saving = ref(false)
const errors = ref<Record<string, string>>({})
const accounts = ref<PayAccount[]>([])
const open = ref<OpenItems | null>(null)
const requests = ref<PaymentRequest[]>([])
const { branches, load: loadBranches } = useBookingBranch()
const form = reactive({
  supplier_id: null as string | null,
  date: today(),
  account_id: '',
  /** The branch whose cash or bank pays; empty means the branch of the bills (an advance must name one). */
  branch_id: '',
  amount: '',
  reference: '',
  notes: '',
  payment_request_id: '',
  /** Asked for when the payment looks like one already made. */
  duplicate_reason: '',
  currency: 'SAR',
  exchange_rate: '1',
})
/** Only bills in the payment's currency can be settled by it. */
const bills = computed(() => (open.value?.bills ?? []).filter((b) => (b.currency ?? 'SAR') === form.currency))
/** bill id => amount set against it */
const shares = ref<Record<string, string>>({})
/** Set while a payment request fills the form, so choosing its supplier does not clear it. */
let prefilling = false
/** The supplier's usual currency, for a payment when nothing is owed in one currency. */
const usual = ref<string | null>(null)

const allocated = computed(() => Object.values(shares.value).reduce((s, v) => s + cents(v), 0) / 100)
const advance = computed(() => (cents(form.amount) - cents(allocated.value)) / 100)

async function loadOpen(): Promise<void> {
  shares.value = {}
  open.value = null
  requests.value = []
  if (!form.supplier_id) return
  const [items, approved] = await Promise.all([
    purchasingApi.openItems(form.supplier_id),
    purchasingApi.requests({ supplier_id: form.supplier_id, status: 'approved', per_page: 100 }).catch(() => null),
  ])
  open.value = items
  requests.value = approved?.data ?? []
  pickCurrency()
}

/**
 * The payment's currency: the supplier's usual one when something is owed in it or nothing is
 * owed at all; otherwise the only currency anything is owed in. A payment request keeps its own.
 */
function pickCurrency(): void {
  if (prefilling || !open.value) return
  const owed = Object.entries(open.value.balances ?? {})
    .filter(([, v]) => Number(v) > 0)
    .map(([code]) => code)
  if (usual.value && (owed.includes(usual.value) || !owed.length)) form.currency = usual.value
  else if (owed.length === 1 && owed[0]) form.currency = owed[0]
}
// The supplier list can arrive after the open items (opened from a supplier's account).
watch(usual, pickCurrency)

onMounted(async () => {
  void loadBranches().catch(() => undefined)
  accounts.value = await purchasingApi.payAccounts().catch(() => [])
  form.account_id = accounts.value.find((a) => a.key === 'bank')?.id ?? accounts.value[0]?.id ?? ''
  if (route.query.supplier) form.supplier_id = String(route.query.supplier)
  if (route.query.request) {
    const r = await purchasingApi.request(String(route.query.request))
    prefilling = true
    form.supplier_id = r.supplier_id
    await loadOpen()
    prefilling = false
    form.payment_request_id = r.id
  }
})

watch(
  () => form.supplier_id,
  () => {
    if (!prefilling) void loadOpen()
  },
)

// Another currency settles other bills.
watch(
  () => form.currency,
  () => {
    if (!prefilling) shares.value = {}
  },
)

// An approved request fills in what it asked for.
watch(
  () => form.payment_request_id,
  async (id) => {
    if (!id) return
    const r = await purchasingApi.request(id)
    form.amount = money2(r.amount)
    shares.value = Object.fromEntries(r.bills.map((b) => [b.bill_id, money2(b.amount)]))
  },
)

/** Fills the bills, oldest due first, from the amount. */
function spread(): void {
  let left = cents(form.amount)
  const next: Record<string, string> = {}
  for (const bill of bills.value) {
    if (left <= 0) break
    const take = Math.min(left, cents(bill.balance))
    next[bill.id] = text(take)
    left -= take
  }
  shares.value = next
}
/** Every open bill in full; the amount follows. */
function payAll(): void {
  shares.value = Object.fromEntries(bills.value.map((b) => [b.id, money2(b.balance)]))
  form.amount = money2(allocated.value)
}
function toggle(billId: string, balance: string): void {
  const next = { ...shares.value }
  if (next[billId]) delete next[billId]
  else next[billId] = money2(balance)
  shares.value = next
  if (cents(form.amount) < cents(allocated.value)) form.amount = money2(allocated.value)
}

async function submit(): Promise<void> {
  saving.value = true
  errors.value = {}
  const bills = Object.entries(shares.value)
    .filter(([, v]) => cents(v) > 0)
    .map(([bill_id, v]) => ({ bill_id, amount: money2(v) }))
  try {
    const done = await purchasingApi.pay({
      supplier_id: form.supplier_id ?? '',
      date: form.date,
      account_id: form.account_id,
      branch_id: form.branch_id || null,
      amount: form.amount,
      reference: form.reference || null,
      notes: form.notes || null,
      payment_request_id: form.payment_request_id || null,
      duplicate_reason: form.duplicate_reason || null,
      currency: form.currency,
      exchange_rate: form.currency === 'SAR' ? null : form.exchange_rate,
      bills,
    })
    toast.success(t('purchasing.payments.saved', { code: done.code }))
    await router.replace({ name: 'purchasing.payment', params: { id: done.id } })
  } catch (error) {
    // "bills.2.amount" belongs to the third bill sent: show it on that bill's row.
    errors.value = Object.fromEntries(
      Object.entries(formErrors(error, t('common.something_wrong'), toast.error)).map(([key, message]) => {
        const n = /^bills\.(\d+)\./.exec(key)?.[1]
        const bill = n === undefined ? undefined : bills[Number(n)]
        return [bill ? `bill:${bill.bill_id}` : key, message]
      }),
    )
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <PageHeader :title="t('purchasing.payments.new')" :subtitle="t('purchasing.payments.intro')">
      <template #actions>
        <AppButton :to="{ name: 'purchasing.payments' }">{{ t('common.cancel') }}</AppButton>
        <AppButton type="submit" variant="primary" :loading="saving" :disabled="!form.supplier_id || !Number(form.amount)">
          {{ t('purchasing.payments.post') }}
        </AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <div class="space-y-6">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SupplierSelect v-model="form.supplier_id" :error="errors.supplier_id" @supplier="(s) => (usual = s?.currency ?? null)" />
          <AppSelect
            v-model="form.account_id"
            :label="t('purchasing.payments.paid_from')"
            :options="accounts.map((a) => ({ value: a.id, label: `${a.code} · ${local(a.name_en, a.name_ar)}` }))"
            :error="errors.account_id"
            required
          />
          <AppSelect
            v-model="form.branch_id"
            :label="t('purchasing.payments.paying_branch')"
            :hint="t('purchasing.payments.paying_branch_hint')"
            :options="[
              { value: '', label: allocated > 0 ? t('purchasing.payments.branch_of_bills') : t('purchasing.payments.choose_branch') },
              ...branches.map((b) => ({ value: b.id, label: local(b.name_en, b.name_ar) })),
            ]"
            :error="errors.branch_id"
            :required="allocated === 0"
          />
          <AppInput v-model="form.date" type="date" :label="t('purchasing.date')" :error="errors.date" />
          <CurrencyPicker v-model:currency="form.currency" v-model:rate="form.exchange_rate" :errors="errors" />
          <AppInput
            v-model="form.amount"
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            :label="t('purchasing.amount')"
            :error="errors.amount"
            required
          />
          <AppInput v-model="form.reference" :label="t('purchasing.payments.reference')" dir="ltr" :error="errors.reference" />
          <AppSelect
            v-if="requests.length || errors.payment_request_id"
            v-model="form.payment_request_id"
            :label="t('purchasing.payments.request')"
            :options="[
              { value: '', label: t('purchasing.payments.no_request') },
              ...requests.map((r) => ({ value: r.id, label: `${r.code} · ${amount(r.amount)}` })),
            ]"
            :error="errors.payment_request_id"
          />
        </div>
      </AppCard>

      <AppCard v-if="open" :title="t('purchasing.payments.open_bills')" :padded="false">
        <template #actions>
          <AppButton size="sm" :disabled="!bills.length" @click="payAll">{{ t('purchasing.payments.pay_all') }}</AppButton>
          <AppButton size="sm" :disabled="!bills.length || !Number(form.amount)" @click="spread">
            {{ t('purchasing.payments.spread') }}
          </AppButton>
        </template>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="w-10" />
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.bill') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.invoice_no') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.date') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.due') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.total') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.owed') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.payments.this_payment') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="b in bills" :key="b.id">
                <td class="ps-4">
                  <input
                    type="checkbox"
                    class="size-4"
                    :checked="!!shares[b.id]"
                    :aria-label="t('purchasing.payments.pick_bill', { code: b.code })"
                    @change="toggle(b.id, b.balance)"
                  />
                </td>
                <td class="px-4 py-2.5 font-mono text-xs">{{ b.code }}</td>
                <td class="px-4 py-2.5 font-mono text-xs">{{ b.number || '—' }}</td>
                <td class="px-4 py-2.5">{{ format.date(b.date) }}</td>
                <td class="px-4 py-2.5" :class="b.due_date && b.due_date < today() ? 'font-medium text-danger' : ''">
                  {{ b.due_date ? format.date(b.due_date) : '—' }}
                </td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(b.total) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(b.balance) }}</td>
                <td class="px-4 py-2 text-end">
                  <input
                    v-model="shares[b.id]"
                    type="number"
                    min="0"
                    step="0.01"
                    :max="b.balance"
                    dir="ltr"
                    class="h-9 w-28 rounded-lg border border-line px-2 text-end"
                    :aria-label="t('purchasing.payments.this_payment')"
                    :class="{ 'border-danger': errors[`bill:${b.id}`] }"
                  />
                  <span v-if="errors[`bill:${b.id}`]" class="mt-1 block text-xs text-danger">{{ errors[`bill:${b.id}`] }}</span>
                </td>
              </tr>
              <tr v-if="!bills.length">
                <td colspan="8" class="px-4 py-6 text-center text-muted">{{ t('purchasing.payments.no_open') }}</td>
              </tr>
            </tbody>
            <tfoot class="text-sm">
              <tr>
                <td colspan="7" class="px-4 pt-3 text-end text-muted">{{ t('purchasing.payments.allocated') }}</td>
                <td class="px-4 pt-3 text-end font-medium tabular-nums">{{ amount(allocated) }}</td>
              </tr>
              <tr>
                <td colspan="7" class="px-4 pb-3 text-end text-muted">
                  {{ advance < 0 ? t('purchasing.payments.short') : t('purchasing.payments.advance') }}
                </td>
                <td class="px-4 pb-3 text-end font-medium tabular-nums" :class="advance < -0.004 ? 'text-danger' : ''">
                  {{ amount(advance, true) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p v-if="open.advances.length || open.debit_notes.length" class="border-t border-line px-4 py-3 text-xs text-muted">
          {{ t('purchasing.payments.credits_waiting') }}
          <RouterLink :to="{ name: 'purchasing.account', query: { supplier: form.supplier_id } }" class="text-primary hover:underline">
            {{ t('purchasing.tabs.account') }}
          </RouterLink>
        </p>
      </AppCard>

      <AppCard>
        <AppTextarea v-model="form.notes" :label="t('purchasing.notes')" :error="errors.notes" />
        <DuplicateReason v-model="form.duplicate_reason" :error="errors.duplicate_reason" />
      </AppCard>
    </div>
  </form>
</template>
