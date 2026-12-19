<script setup lang="ts">
import { Ban, ExternalLink } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { today, useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type OpenItems, type PayAccount, type PaymentDetail, type PaymentRequest } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { formErrors, money2, useSuppliers } from '../shared'

/**
 * One payment to a supplier, set against as many of their open bills as it covers. What is left
 * over stays as an advance to set against later bills.
 */
const props = defineProps<{ id?: string }>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount } = useBooks()
const { suppliers, load: loadSuppliers } = useSuppliers()

const payment = ref<PaymentDetail | null>(null)
const loading = ref(!!props.id)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const accounts = ref<PayAccount[]>([])
const open = ref<OpenItems | null>(null)
const requests = ref<PaymentRequest[]>([])
const form = reactive({
  supplier_id: null as string | null,
  date: today(),
  account_id: '',
  amount: '',
  reference: '',
  notes: '',
  payment_request_id: '',
})
/** Set while a payment request fills the form, so choosing its supplier does not clear it. */
let prefilling = false
/** bill id => amount set against it */
const shares = ref<Record<string, string>>({})

const allocated = computed(() => Object.values(shares.value).reduce((s, v) => s + Number(v || 0), 0))
const advance = computed(() => Number(form.amount || 0) - allocated.value)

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
}

onMounted(async () => {
  if (props.id) {
    try {
      payment.value = await purchasingApi.payment(props.id)
    } finally {
      loading.value = false
    }
    return
  }
  void loadSuppliers()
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

/** Fills the bills oldest-due first from the amount, or the amount from the ticked bills. */
function spread(): void {
  let left = Number(form.amount || 0)
  const next: Record<string, string> = {}
  for (const bill of open.value?.bills ?? []) {
    if (left <= 0) break
    const take = Math.min(left, Number(bill.balance))
    next[bill.id] = money2(take)
    left -= take
  }
  shares.value = next
}
function payAll(): void {
  shares.value = Object.fromEntries((open.value?.bills ?? []).map((b) => [b.id, money2(b.balance)]))
  form.amount = money2(allocated.value)
}
function toggle(billId: string, balance: string): void {
  if (shares.value[billId]) {
    const next = { ...shares.value }
    delete next[billId]
    shares.value = next
  } else {
    shares.value = { ...shares.value, [billId]: money2(balance) }
  }
  if (!form.amount || Number(form.amount) < allocated.value) form.amount = money2(allocated.value)
}

async function submit(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const done = await purchasingApi.pay({
      supplier_id: form.supplier_id ?? '',
      date: form.date,
      account_id: form.account_id,
      amount: form.amount,
      reference: form.reference || null,
      notes: form.notes || null,
      payment_request_id: form.payment_request_id || null,
      bills: Object.entries(shares.value)
        .filter(([, v]) => Number(v) > 0)
        .map(([bill_id, v]) => ({ bill_id, amount: money2(v) })),
    })
    toast.success(t('purchasing.payments.saved', { code: done.code }))
    await router.replace({ name: 'purchasing.payment', params: { id: done.id } })
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

async function voidIt(): Promise<void> {
  if (!payment.value || !(await ask.confirm(t('purchasing.payments.void_confirm', { code: payment.value.code })))) return
  saving.value = true
  try {
    await purchasingApi.voidPayment(payment.value.id)
    toast.success(t('purchasing.payments.voided'))
    await router.replace({ name: 'purchasing.payments' })
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageLoader v-if="loading" />

  <!-- A payment made -->
  <div v-else-if="payment">
    <PageHeader :title="payment.code" :subtitle="local(payment.supplier.name_en, payment.supplier.name_ar)">
      <template #actions>
        <AppButton v-if="payment.entry" :icon="ExternalLink" :to="{ name: 'accounting.journal', params: { id: payment.entry.id } }">
          {{ payment.entry.code }}
        </AppButton>
        <AppButton :to="{ name: 'purchasing.account', query: { supplier: payment.supplier_id } }">{{
          t('purchasing.tabs.account')
        }}</AppButton>
        <AppButton v-if="session.can('purchasing.pay')" variant="danger" :icon="Ban" :loading="saving" @click="voidIt">
          {{ t('purchasing.payments.void') }}
        </AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />
    <div class="space-y-6">
      <AppCard>
        <dl class="grid gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.date') }}</dt>
            <dd>{{ format.date(payment.date) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.payments.paid_from') }}</dt>
            <dd>{{ local(payment.account.name_en, payment.account.name_ar) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.reference') }}</dt>
            <dd class="font-mono">{{ payment.reference || '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.amount') }}</dt>
            <dd class="font-semibold tabular-nums">{{ amount(payment.amount) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.payments.allocated') }}</dt>
            <dd class="tabular-nums">{{ amount(payment.allocated) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.payments.advance') }}</dt>
            <dd class="tabular-nums">{{ amount(payment.unallocated, true) }}</dd>
          </div>
        </dl>
        <p v-if="payment.notes" class="mt-4 text-sm whitespace-pre-line text-ink-soft">{{ payment.notes }}</p>
      </AppCard>
      <AppCard :title="t('purchasing.payments.bills_settled')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.bill') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.invoice_no') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.date') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.total') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.payments.this_payment') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="a in payment.allocations" :key="a.id">
              <td class="px-4 py-2.5">
                <RouterLink
                  :to="{ name: 'accounting.bill', params: { id: a.bill.id } }"
                  class="font-mono text-xs text-primary hover:underline"
                >
                  {{ a.bill.code }}
                </RouterLink>
              </td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ a.bill.number || '—' }}</td>
              <td class="px-4 py-2.5">{{ format.date(a.bill.bill_date) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.bill.total) }}</td>
              <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ amount(a.amount) }}</td>
            </tr>
            <tr v-if="!payment.allocations.length">
              <td colspan="5" class="px-4 py-6 text-center text-muted">{{ t('purchasing.payments.all_advance') }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </div>

  <!-- A new payment -->
  <form v-else novalidate @submit.prevent="submit">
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
          <AppSelect
            v-model="form.supplier_id"
            :label="t('purchasing.supplier')"
            :placeholder="t('purchasing.choose_supplier')"
            :options="suppliers.map((s) => ({ value: s.id, label: local(s.name_en, s.name_ar) }))"
            :error="errors.supplier_id"
            required
          />
          <AppSelect
            v-model="form.account_id"
            :label="t('purchasing.payments.paid_from')"
            :options="accounts.map((a) => ({ value: a.id, label: `${a.code} · ${local(a.name_en, a.name_ar)}` }))"
            :error="errors.account_id"
            required
          />
          <AppInput v-model="form.date" type="date" :label="t('purchasing.date')" :error="errors.date" />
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
          <AppButton size="sm" :disabled="!open.bills.length" @click="payAll">{{ t('purchasing.payments.pay_all') }}</AppButton>
          <AppButton size="sm" :disabled="!open.bills.length || !Number(form.amount)" @click="spread">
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
              <tr v-for="b in open.bills" :key="b.id">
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
                    :class="{ 'border-danger': errors[`bills.${Object.keys(shares).indexOf(b.id)}.amount`] }"
                  />
                </td>
              </tr>
              <tr v-if="!open.bills.length">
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
      </AppCard>
    </div>
  </form>
</template>
