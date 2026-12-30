<script setup lang="ts">
import DuplicateReason from '@/modules/purchasing/components/DuplicateReason.vue'
import { toBase } from '@/modules/accounting/currency'
import CurrencyPicker from '@/modules/accounting/currency/CurrencyPicker.vue'
import { halalas, percentOf, sar, text, total } from '@/app/money'
import { ask } from '@/composables/useAsk'
import { Ban, Banknote, BookCheck, Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import AccountingTabs from '../components/AccountingTabs.vue'
import AccountSelect from '../components/AccountSelect.vue'
import BillPayments from '../components/BillPayments.vue'
import BillSettlements from '../components/BillSettlements.vue'
import BillStatus from '../components/BillStatus.vue'
import { accountingApi, type Account, type BillDetail, type Supplier } from '../api'
import { fieldErrors, today, useBooks } from '../shared'

/**
 * A supplier bill. A new bill or a draft is a form; posting puts it in the books (expense or
 * stock, VAT to claim back, owed to the supplier); then it is paid from a cash or bank account.
 */
const props = defineProps<{ id?: string }>()
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const router = useRouter()
const { local, amount } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()
const canManage = computed(() => session.can('accounting.manage'))

const bill = ref<BillDetail | null>(null)
const payments = useTemplateRef<InstanceType<typeof BillPayments>>('payments')
const accounts = ref<Account[]>([])
/** Cash and bank accounts only: a bill is not paid from stock, VAT or depreciation. */
const payIds = ref<Set<string>>(new Set())
const payAccounts = computed(() => accounts.value.filter((a) => payIds.value.has(a.id)))
const suppliers = ref<Supplier[]>([])
const loaded = ref(false)

type VatTreatment = 'standard' | 'zero' | 'exempt' | 'out_of_scope'
type Line = {
  account_id: string | null
  description: string
  amount: string
  vat_rate: string
  vat_treatment: VatTreatment
  vat: string
  vatTyped: boolean
}
/** What the VAT picker offers: the standard rate, then the treatments that carry no VAT. */
const VAT_CHOICES = ['15', 'zero', 'exempt', 'out_of_scope'] as const
const vatChoice = (l: Line) => (l.vat_treatment === 'standard' ? String(Number(l.vat_rate)) : l.vat_treatment)
function chooseVat(l: Line, choice: string): void {
  l.vat_treatment = choice === 'zero' || choice === 'exempt' || choice === 'out_of_scope' ? choice : 'standard'
  l.vat_rate = l.vat_treatment === 'standard' ? choice : '0'
  l.vatTyped = false
}
const blank = (account: string | null = null): Line => ({
  account_id: account,
  description: '',
  amount: '',
  vat_rate: '15',
  vat_treatment: 'standard',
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
  /** Asked for when the payment looks like one already made to the supplier. */
  duplicate_reason: string
  currency: string
  exchange_rate: string
}>({
  supplier_id: '',
  branch_id: '',
  number: '',
  bill_date: today(),
  due_date: '',
  notes: '',
  lines: [blank()],
  pay_from: null,
  duplicate_reason: '',
  currency: 'SAR',
  exchange_rate: '1',
})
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
      vat_treatment: l.vat_treatment ?? (Number(l.vat_rate) > 0 ? 'standard' : 'zero'),
      vat: String(Number(l.vat)),
      vatTyped: true,
    })),
    pay_from: null,
    currency: b.currency ?? 'SAR',
    exchange_rate: String(Number(b.exchange_rate ?? 1)),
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
        currency: 'SAR',
        exchange_rate: '1',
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
  payIds.value = new Set(await accountingApi.payAccounts().catch(() => []))
  suppliers.value = s?.data ?? []
  await load()
})

/** The supplier's usual account fills the empty lines. */
watch(
  () => form.supplier_id,
  (id) => {
    const supplier = suppliers.value.find((s) => s.id === id)
    if (!supplier || !editable.value) return
    // A new bill starts in the supplier's usual currency.
    if (!props.id && supplier.currency) form.currency = supplier.currency
    for (const line of form.lines) if (!line.account_id) line.account_id = supplier.default_account_id
  },
)

/** A line's VAT in halalas: as typed, or the rate of its amount. */
const lineVat = (l: Line) => (l.vatTyped ? halalas(l.vat) : percentOf(halalas(l.amount), l.vat_rate || 0))
/** A typed VAT more than 5 halalas from amount × rate (rounding only) is refused on saving: shown at once. */
const vatOff = (l: Line) => l.vatTyped && Math.abs(halalas(l.vat) - percentOf(halalas(l.amount), l.vat_rate || 0)) > 5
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
    currency: form.currency,
    exchange_rate: form.currency === 'SAR' ? null : form.exchange_rate,
    lines: lines.map((l) => ({
      account_id: l.account_id!,
      description: l.description || null,
      amount: Number(l.amount),
      vat_rate: Number(l.vat_rate) || 0,
      vat_treatment: l.vat_treatment,
      vat: l.vatTyped ? Number(l.vat) || 0 : null,
    })),
    post,
    pay_from: post ? form.pay_from : null,
    duplicate_reason: post && form.pay_from ? form.duplicate_reason || null : null,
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
      saved = await accountingApi.updateBill(bill.value.id, { ...data, post: undefined, pay_from: undefined, duplicate_reason: undefined })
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
    if (fields) {
      errors.value = { ...fields, lines: Object.entries(fields).find(([k]) => k.startsWith('lines'))?.[1] ?? '' }
      // A refusal on a field this form does not show by itself (the currency, the rate…) still says why.
      const shown = ['supplier_id', 'number', 'bill_date', 'due_date', 'pay_from', 'duplicate_reason']
      const hidden = Object.entries(fields).find(([k]) => !shown.includes(k) && !k.startsWith('lines'))
      if (hidden) toast.error(hidden[1])
    } else toast.error(errorMessage(error, t('common.something_wrong')))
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
          @click="payments?.openPay()"
        >
          {{ t('accounting.bills.pay') }}
        </AppButton>
        <AppButton
          v-if="
            bill.status !== 'cancelled' &&
            !bill.payments.length &&
            (!bill.source_type || bill.source_type === 'asset_maintenance') &&
            !bill.allocations?.length
          "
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
    <div v-else class="grid gap-4 [&>*]:min-w-0">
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
            v-else-if="bill.source && bill.source_type === 'asset_maintenance'"
            :to="{ name: 'maintenance.show', params: { id: bill.source.id } }"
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
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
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
            <span class="text-sm font-medium text-ink-soft">{{ t('accounting.branch') }} <span class="text-danger">*</span></span>
            <select
              v-model="form.branch_id"
              :disabled="!editable"
              class="h-10 w-full min-w-0 truncate rounded-lg border bg-surface px-3 text-sm disabled:bg-surface-muted"
              :class="errors.branch_id ? 'border-danger' : 'border-line'"
            >
              <option value="">{{ t('accounting.bills.pick_branch') }}</option>
              <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
            </select>
            <span v-if="errors.branch_id" class="text-xs text-danger">{{ errors.branch_id }}</span>
          </label>
          <AppInput
            v-model="form.bill_date"
            type="date"
            :max="today()"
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
          <CurrencyPicker v-model:currency="form.currency" v-model:rate="form.exchange_rate" :errors="errors" :disabled="!editable" />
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
                      :value="vatChoice(line)"
                      class="h-10 w-full rounded-lg border border-line bg-surface px-2 text-end"
                      @change="chooseVat(line, ($event.target as HTMLSelectElement).value)"
                    >
                      <option v-for="c in VAT_CHOICES" :key="c" :value="c">{{ t(`accounting.bills.vat_choice.${c}`) }}</option>
                    </select>
                  </td>
                  <td class="px-4 py-2">
                    <input
                      :value="line.vatTyped ? line.vat : text(lineVat(line))"
                      :disabled="line.vat_treatment !== 'standard'"
                      type="number"
                      min="0"
                      step="0.01"
                      dir="ltr"
                      class="h-10 w-full rounded-lg border bg-surface px-3 text-end tabular-nums"
                      :class="vatOff(line) ? 'border-danger text-danger' : 'border-line'"
                      :title="
                        vatOff(line)
                          ? t('accounting.bills.vat_off', { vat: text(percentOf(halalas(line.amount), line.vat_rate || 0)) })
                          : t('accounting.bills.vat_typed_hint')
                      "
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
                  <td class="px-4 py-2.5 text-end tabular-nums">
                    {{
                      line.vat_treatment === 'standard'
                        ? `${Number(line.vat_rate)}%`
                        : t(`accounting.bills.vat_choice.${line.vat_treatment}`)
                    }}
                  </td>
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
                <td colspan="2" class="px-4 py-2 text-end text-base tabular-nums">
                  {{ amount(totals.total)
                  }}<span v-if="form.currency && form.currency !== 'SAR'" class="ms-1 text-xs text-muted">{{ form.currency }}</span>
                  <span v-if="form.currency !== 'SAR'" class="block text-xs text-muted">
                    {{ amount(toBase(totals.total, form.exchange_rate)) }} SAR
                  </span>
                </td>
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
                  {{ amount(bill.balance)
                  }}<span v-if="bill.currency && bill.currency !== 'SAR'" class="ms-1 text-xs">{{ bill.currency }}</span>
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
            <AccountSelect
              v-model="form.pay_from"
              :accounts="payAccounts"
              :types="['asset']"
              :placeholder="t('accounting.bills.pay_later')"
            />
            <span v-if="errors.pay_from" class="text-xs text-danger">{{ errors.pay_from }}</span>
            <span v-else class="text-xs text-muted">{{ t('accounting.bills.paid_now_hint') }}</span>
          </label>
          <DuplicateReason v-if="form.pay_from" v-model="form.duplicate_reason" :error="errors.duplicate_reason" class="sm:col-span-2" />
        </div>
      </AppCard>

      <div v-if="editable" class="flex flex-wrap justify-end gap-2">
        <AppButton :to="{ name: 'accounting.bills' }">{{ t('common.cancel') }}</AppButton>
        <AppButton :loading="saving" @click="save(false)">{{ t('accounting.bills.save_draft') }}</AppButton>
        <AppButton variant="primary" :icon="BookCheck" :loading="saving" @click="save(true)">
          {{ form.pay_from ? t('accounting.bills.post_and_pay') : t('accounting.bills.post') }}
        </AppButton>
      </div>

      <BillSettlements v-if="bill?.allocations?.length" :bill="bill" />

      <BillPayments v-if="bill" ref="payments" :bill="bill" :accounts="payAccounts" :can-manage="canManage" @changed="(b) => (bill = b)" />
    </div>
  </div>
</template>
