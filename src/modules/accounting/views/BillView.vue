<script setup lang="ts">
import { halalas, percentOf, sar, text, total } from '@/app/money'
import { ask } from '@/composables/useAsk'
import { Ban, Banknote, BookCheck, Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import AccountingTabs from '../components/AccountingTabs.vue'
import AccountSelect from '../components/AccountSelect.vue'
import BillStatus from '../components/BillStatus.vue'
import { accountingApi, type Account, type BillDetail, type Supplier } from '../api'
import { fieldErrors, today, useBooks } from '../shared'

/**
 * A supplier bill. A new bill or a draft is a form; posting puts it in the books (expense or
 * stock, VAT to claim back, owed to the supplier); then it is paid from a cash or bank account.
 */
const props = defineProps<{ id?: string }>()
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const router = useRouter()
const { local, amount } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()
const canManage = computed(() => session.can('accounting.manage'))

const bill = ref<BillDetail | null>(null)
const accounts = ref<Account[]>([])
const suppliers = ref<Supplier[]>([])
const loaded = ref(false)

type Line = { account_id: string | null; description: string; amount: string; vat_rate: string; vat: string; vatTyped: boolean }
const blank = (account: string | null = null): Line => ({
  account_id: account,
  description: '',
  amount: '',
  vat_rate: '15',
  vat: '',
  vatTyped: false,
})
const form = reactive<{
  supplier_id: string
  branch_id: string
  number: string
  bill_date: string
  due_date: string
  notes: string
  lines: Line[]
  pay_from: string | null
}>({ supplier_id: '', branch_id: '', number: '', bill_date: today(), due_date: '', notes: '', lines: [blank()], pay_from: null })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

const editable = computed(() => canManage.value && (!props.id || bill.value?.status === 'draft'))

function fill(b: BillDetail): void {
  Object.assign(form, {
    supplier_id: b.supplier_id,
    branch_id: b.branch_id ?? '',
    number: b.number ?? '',
    bill_date: b.bill_date.slice(0, 10),
    due_date: b.due_date?.slice(0, 10) ?? '',
    notes: b.notes ?? '',
    lines: b.lines.map((l) => ({
      account_id: l.account_id,
      description: l.description ?? '',
      amount: String(Number(l.amount)),
      vat_rate: String(Number(l.vat_rate)),
      vat: String(Number(l.vat)),
      vatTyped: true,
    })),
    pay_from: null,
  })
}

async function load(): Promise<void> {
  loaded.value = false
  errors.value = {}
  try {
    if (props.id) {
      bill.value = await accountingApi.bill(props.id)
      fill(bill.value)
    } else {
      bill.value = null
      Object.assign(form, {
        supplier_id: '',
        branch_id: '',
        number: '',
        bill_date: today(),
        due_date: '',
        notes: '',
        lines: [blank()],
        pay_from: null,
      })
    }
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loaded.value = true
  }
}
watch(() => props.id, load)
onMounted(async () => {
  void loadBranches()
  const [a, s] = await Promise.all([accountingApi.accounts().catch(() => []), accountingApi.suppliers({ per_page: 200 }).catch(() => null)])
  accounts.value = a
  suppliers.value = s?.data ?? []
  await load()
})

/** The supplier's usual account fills the empty lines. */
watch(
  () => form.supplier_id,
  (id) => {
    const supplier = suppliers.value.find((s) => s.id === id)
    if (!supplier || !editable.value) return
    for (const line of form.lines) if (!line.account_id) line.account_id = supplier.default_account_id
  },
)

/** A line's VAT in halalas: as typed, or the rate of its amount. */
const lineVat = (l: Line) => (l.vatTyped ? halalas(l.vat) : percentOf(halalas(l.amount), l.vat_rate || 0))
const totals = computed(() => {
  const subtotal = total(form.lines.map((l) => l.amount))
  const vat = form.lines.reduce((s, l) => s + lineVat(l), 0)
  return { subtotal: sar(subtotal), vat: sar(vat), total: sar(subtotal + vat) }
})

function payload(post: boolean) {
  const lines = form.lines.filter((l) => l.account_id && Number(l.amount) > 0)
  return {
    supplier_id: form.supplier_id,
    branch_id: form.branch_id || null,
    number: form.number || null,
    bill_date: form.bill_date,
    due_date: form.due_date || null,
    notes: form.notes || null,
    lines: lines.map((l) => ({
      account_id: l.account_id!,
      description: l.description || null,
      amount: Number(l.amount),
      vat_rate: Number(l.vat_rate) || 0,
      vat: l.vatTyped ? Number(l.vat) || 0 : null,
    })),
    post,
    pay_from: post ? form.pay_from : null,
  }
}

async function save(post: boolean): Promise<void> {
  errors.value = {}
  const data = payload(post)
  if (!data.lines.length) {
    errors.value = { lines: t('accounting.bills.no_lines') }
    return
  }
  saving.value = true
  try {
    let saved: BillDetail
    if (props.id && bill.value) {
      saved = await accountingApi.updateBill(bill.value.id, { ...data, post: undefined, pay_from: undefined })
      if (post) saved = await accountingApi.postBill(saved.id)
    } else {
      saved = await accountingApi.createBill(data)
    }
    toast.success(post ? t('accounting.bills.posted_toast', { code: saved.code }) : t('accounting.bills.saved_toast', { code: saved.code }))
    if (props.id) {
      bill.value = saved
      fill(saved)
    } else {
      await router.replace({ name: 'accounting.bill', params: { id: saved.id } })
    }
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) errors.value = { ...fields, lines: Object.entries(fields).find(([k]) => k.startsWith('lines'))?.[1] ?? '' }
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function cancelBill(): Promise<void> {
  if (!bill.value || !(await ask.confirm(t('accounting.bills.cancel_confirm', { code: bill.value.code })))) return
  try {
    bill.value = await accountingApi.cancelBill(bill.value.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

// ---- Payments -------------------------------------------------------------------------------
const payOpen = ref(false)
const payForm = reactive({ date: today(), account_id: null as string | null, amount: '', reference: '' })
const payErrors = ref<Record<string, string>>({})
const paying = ref(false)
function openPay(): void {
  if (!bill.value) return
  Object.assign(payForm, { date: today(), amount: bill.value.balance, reference: '' })
  payErrors.value = {}
  payOpen.value = true
}
async function pay(): Promise<void> {
  if (!bill.value || !payForm.account_id) {
    payErrors.value = { account_id: t('accounting.pick_account') }
    return
  }
  paying.value = true
  payErrors.value = {}
  try {
    bill.value = await accountingApi.payBill(bill.value.id, {
      date: payForm.date,
      account_id: payForm.account_id,
      amount: Number(payForm.amount),
      reference: payForm.reference || null,
    })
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
  if (!bill.value || !(await ask.confirm(t('accounting.bills.unpay_confirm')))) return
  try {
    bill.value = await accountingApi.unpayBill(bill.value.id, paymentId)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

const accountName = (id: string | null) => {
  const a = accounts.value.find((x) => x.id === id)
  return a ? `${a.code} · ${local(a.name_en, a.name_ar)}` : '—'
}
</script>

<template>
  <div>
    <PageHeader :title="bill ? bill.code : t('accounting.bills.new')">
      <template v-if="bill && canManage" #actions>
        <AppButton
          v-if="bill.kind !== 'debit_note' && session.can('purchasing.pay')"
          :to="{ name: 'purchasing.payment.create', query: { supplier: bill.supplier_id } }"
          :disabled="bill.status !== 'posted' || Number(bill.balance) <= 0"
        >
          {{ t('purchasing.payments.new') }}
        </AppButton>
        <AppButton
          v-if="bill.status === 'posted' && Number(bill.balance) > 0 && bill.kind !== 'debit_note'"
          variant="primary"
          :icon="Banknote"
          @click="openPay"
        >
          {{ t('accounting.bills.pay') }}
        </AppButton>
        <AppButton
          v-if="bill.status !== 'cancelled' && !bill.payments.length && !bill.source_type && !bill.allocations?.length"
          variant="danger"
          :icon="Ban"
          @click="cancelBill"
        >
          {{ t('accounting.bills.cancel') }}
        </AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <PageLoader v-if="!loaded" />
    <div v-else class="grid gap-4">
      <AppCard>
        <div v-if="bill" class="mb-4 flex flex-wrap items-center gap-3">
          <BillStatus :bill="bill" />
          <AppBadge v-if="bill.kind === 'debit_note'" tone="danger">{{ t('purchasing.debit_note') }}</AppBadge>
          <RouterLink
            v-if="bill.source && bill.source_type === 'landed_cost'"
            :to="{ name: 'purchasing.landed.show', params: { id: bill.source.id } }"
            class="text-sm text-primary hover:underline"
          >
            {{ t('purchasing.bills.from', { code: bill.source.code }) }}
          </RouterLink>
          <RouterLink
            v-else-if="bill.source"
            :to="{ name: 'inventory.operations.show', params: { id: bill.source.id } }"
            class="text-sm text-primary hover:underline"
          >
            {{ t('purchasing.bills.from', { code: bill.source.code }) }}
          </RouterLink>
          <RouterLink
            v-if="bill.entry"
            :to="{ name: 'accounting.journal', params: { id: bill.entry.id } }"
            class="text-sm text-ink-soft hover:underline"
          >
            {{ t('accounting.bills.entry', { code: bill.entry.code }) }}
          </RouterLink>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label class="grid gap-1.5">
            <span class="text-sm font-medium text-ink-soft">{{ t('accounting.bills.supplier') }} <span class="text-danger">*</span></span>
            <select
              v-model="form.supplier_id"
              :disabled="!editable"
              class="h-10 rounded-lg border bg-surface px-3 text-sm disabled:bg-surface-muted"
              :class="errors.supplier_id ? 'border-danger' : 'border-line'"
            >
              <option value="">{{ t('accounting.bills.pick_supplier') }}</option>
              <option v-for="s in suppliers" :key="s.id" :value="s.id">{{ local(s.name_en, s.name_ar) }}</option>
              <option v-if="bill && !suppliers.some((s) => s.id === bill!.supplier_id)" :value="bill.supplier_id">
                {{ local(bill.supplier.name_en, bill.supplier.name_ar) }}
              </option>
            </select>
            <span v-if="errors.supplier_id" class="text-xs text-danger">{{ errors.supplier_id }}</span>
            <RouterLink
              v-if="editable && !suppliers.length"
              :to="{ name: 'accounting.suppliers' }"
              class="text-xs text-info hover:underline"
            >
              {{ t('accounting.suppliers.new') }}
            </RouterLink>
          </label>
          <AppInput v-model="form.number" :label="t('accounting.bills.number')" :error="errors.number" :disabled="!editable" dir="ltr" />
          <label class="grid gap-1.5">
            <span class="text-sm font-medium text-ink-soft">{{ t('accounting.branch') }}</span>
            <select
              v-model="form.branch_id"
              :disabled="!editable"
              class="h-10 rounded-lg border border-line bg-surface px-3 text-sm disabled:bg-surface-muted"
            >
              <option value="">{{ t('accounting.no_branch') }}</option>
              <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
            </select>
          </label>
          <AppInput
            v-model="form.bill_date"
            type="date"
            :label="t('accounting.bills.bill_date')"
            :error="errors.bill_date"
            :disabled="!editable"
            required
          />
          <AppInput
            v-model="form.due_date"
            type="date"
            :label="t('accounting.bills.due_date')"
            :error="errors.due_date"
            :hint="editable && !form.due_date ? t('accounting.bills.due_hint') : undefined"
            :disabled="!editable"
          />
        </div>
      </AppCard>

      <AppCard :padded="false">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium" style="min-width: 15rem">{{ t('accounting.bills.what') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('accounting.bills.description') }}</th>
                <th class="w-32 px-4 py-3 text-end font-medium">{{ t('accounting.bills.before_vat') }}</th>
                <th class="w-24 px-4 py-3 text-end font-medium">{{ t('accounting.bills.vat_rate') }}</th>
                <th class="w-28 px-4 py-3 text-end font-medium">{{ t('accounting.vat') }}</th>
                <th v-if="editable" class="w-10" />
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="(line, i) in form.lines" :key="i">
                <template v-if="editable">
                  <td class="px-4 py-2"><AccountSelect v-model="line.account_id" :accounts="accounts" :types="['expense', 'asset']" /></td>
                  <td class="px-4 py-2">
                    <input v-model="line.description" class="h-10 w-full rounded-lg border border-line bg-surface px-3" />
                  </td>
                  <td class="px-4 py-2">
                    <input
                      v-model="line.amount"
                      type="number"
                      min="0"
                      step="0.01"
                      dir="ltr"
                      class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-end tabular-nums"
                      @input="line.vatTyped = false"
                    />
                  </td>
                  <td class="px-4 py-2">
                    <select
                      v-model="line.vat_rate"
                      class="h-10 w-full rounded-lg border border-line bg-surface px-2 text-end"
                      @change="line.vatTyped = false"
                    >
                      <option value="15">15%</option>
                      <option value="0">0%</option>
                    </select>
                  </td>
                  <td class="px-4 py-2">
                    <input
                      :value="line.vatTyped ? line.vat : text(lineVat(line))"
                      type="number"
                      min="0"
                      step="0.01"
                      dir="ltr"
                      class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-end tabular-nums"
                      :title="t('accounting.bills.vat_typed_hint')"
                      @input="((line.vat = ($event.target as HTMLInputElement).value), (line.vatTyped = true))"
                    />
                  </td>
                  <td class="pe-2">
                    <button
                      v-if="form.lines.length > 1"
                      type="button"
                      class="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                      :title="t('common.delete')"
                      @click="form.lines.splice(i, 1)"
                    >
                      <Trash2 class="size-4" />
                    </button>
                  </td>
                </template>
                <template v-else>
                  <td class="px-4 py-2.5">{{ accountName(line.account_id) }}</td>
                  <td class="px-4 py-2.5 text-ink-soft">{{ line.description }}</td>
                  <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(line.amount) }}</td>
                  <td class="px-4 py-2.5 text-end tabular-nums">{{ Number(line.vat_rate) }}%</td>
                  <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(line.vat) }}</td>
                </template>
              </tr>
            </tbody>
            <tfoot class="border-t-2 border-line">
              <tr>
                <td class="px-4 py-2">
                  <AppButton
                    v-if="editable"
                    size="sm"
                    :icon="Plus"
                    @click="form.lines.push(blank(suppliers.find((s) => s.id === form.supplier_id)?.default_account_id ?? null))"
                  >
                    {{ t('accounting.add_line') }}
                  </AppButton>
                </td>
                <td colspan="2" class="px-4 py-2 text-end text-ink-soft">{{ t('accounting.bills.subtotal') }}</td>
                <td colspan="2" class="px-4 py-2 text-end tabular-nums">{{ amount(totals.subtotal) }}</td>
                <td v-if="editable" />
              </tr>
              <tr>
                <td />
                <td colspan="2" class="px-4 py-2 text-end text-ink-soft">{{ t('accounting.vat') }}</td>
                <td colspan="2" class="px-4 py-2 text-end tabular-nums">{{ amount(totals.vat) }}</td>
                <td v-if="editable" />
              </tr>
              <tr class="font-semibold">
                <td />
                <td colspan="2" class="px-4 py-2 text-end">{{ t('accounting.total') }}</td>
                <td colspan="2" class="px-4 py-2 text-end text-base tabular-nums">{{ amount(totals.total) }}</td>
                <td v-if="editable" />
              </tr>
              <tr v-if="bill && bill.status === 'posted'">
                <td />
                <td colspan="2" class="px-4 pt-0 pb-3 text-end text-ink-soft">{{ t('accounting.bills.to_pay') }}</td>
                <td
                  colspan="2"
                  class="px-4 pt-0 pb-3 text-end font-semibold tabular-nums"
                  :class="Number(bill.balance) > 0 ? 'text-danger' : 'text-success'"
                >
                  {{ amount(bill.balance) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </AppCard>
      <p v-if="errors.lines" class="text-sm text-danger">{{ errors.lines }}</p>

      <AppCard v-if="editable || form.notes">
        <AppTextarea v-model="form.notes" :label="t('accounting.bills.notes')" :disabled="!editable" />
        <div v-if="editable" class="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <label class="grid gap-1.5">
            <span class="text-sm font-medium text-ink-soft">{{ t('accounting.bills.paid_now') }}</span>
            <AccountSelect v-model="form.pay_from" :accounts="accounts" :types="['asset']" :placeholder="t('accounting.bills.pay_later')" />
            <span class="text-xs text-muted">{{ t('accounting.bills.paid_now_hint') }}</span>
          </label>
        </div>
      </AppCard>

      <div v-if="editable" class="flex flex-wrap justify-end gap-2">
        <AppButton :to="{ name: 'accounting.bills' }">{{ t('common.cancel') }}</AppButton>
        <AppButton :loading="saving" @click="save(false)">{{ t('accounting.bills.save_draft') }}</AppButton>
        <AppButton variant="primary" :icon="BookCheck" :loading="saving" @click="save(true)">
          {{ form.pay_from ? t('accounting.bills.post_and_pay') : t('accounting.bills.post') }}
        </AppButton>
      </div>

      <AppCard v-if="bill?.allocations?.length" :title="t('purchasing.bills.settled')" :padded="false">
        <table class="w-full text-sm">
          <tbody class="divide-y divide-line">
            <tr v-for="a in bill.allocations" :key="a.id">
              <td class="px-4 py-2.5">{{ format.date(a.date) }}</td>
              <td class="px-4 py-2.5">
                <template v-if="bill.kind === 'debit_note'">
                  {{ t('purchasing.bills.against') }}
                  <RouterLink
                    :to="{ name: 'accounting.bill', params: { id: a.bill_id } }"
                    class="font-mono text-xs text-primary hover:underline"
                    >{{ a.bill_code }}</RouterLink
                  >
                </template>
                <RouterLink
                  v-else-if="a.supplier_payment_id"
                  :to="{ name: 'purchasing.payment', params: { id: a.supplier_payment_id } }"
                  class="font-mono text-xs text-primary hover:underline"
                  >{{ t('purchasing.bills.by_payment', { code: a.payment_code }) }}</RouterLink
                >
                <RouterLink
                  v-else-if="a.debit_note_id"
                  :to="{ name: 'accounting.bill', params: { id: a.debit_note_id } }"
                  class="font-mono text-xs text-primary hover:underline"
                  >{{ t('purchasing.bills.by_note', { code: a.debit_note_code }) }}</RouterLink
                >
              </td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.amount) }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>

      <AppCard v-if="bill && bill.payments.length" :title="t('accounting.bills.payments')" :padded="false">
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
    </div>

    <AppDialog v-model:open="payOpen" :title="t('accounting.bills.pay')">
      <div class="grid gap-4">
        <label class="grid gap-1.5">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.bills.pay_from') }}</span>
          <AccountSelect v-model="payForm.account_id" :accounts="accounts" :types="['asset']" :invalid="!!payErrors.account_id" />
          <span v-if="payErrors.account_id" class="text-xs text-danger">{{ payErrors.account_id }}</span>
        </label>
        <AppInput v-model="payForm.amount" type="number" :label="t('accounting.amount')" :error="payErrors.amount" dir="ltr" />
        <AppInput v-model="payForm.date" type="date" :label="t('accounting.date')" :error="payErrors.date" />
        <AppInput v-model="payForm.reference" :label="t('accounting.bills.pay_reference')" :error="payErrors.reference" />
      </div>
      <template #footer>
        <AppButton @click="payOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="paying" @click="pay">{{ t('accounting.bills.pay') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
