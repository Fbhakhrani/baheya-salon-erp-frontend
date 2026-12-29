<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { ArrowRight, Ban, Plus } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import AccountingTabs from '../components/AccountingTabs.vue'
import { accountingApi, type MoneyAccount, type MoneyTransfer, type Paged } from '../api'
import { fieldErrors, today, useBooks } from '../shared'

/**
 * Money moved between the salon's own accounts: card and STC Pay takings settled into the bank
 * (less the bank's fee), Tabby/Tamara/Amazon payouts, cash deposited at the bank, petty cash topped up.
 */
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const { local, amount } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()
const canManage = computed(() => session.can('accounting.manage'))

const accounts = ref<MoneyAccount[]>([])
const filters = reactive({ account_id: '', status: '', from: '', to: '', sort: '' })
const page = ref<Paged<MoneyTransfer> | null>(null)
const loading = ref(false)
const perPage = ref(50)

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await accountingApi.transfers({ ...filters, page: pageNo, per_page: perPage.value })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
async function loadAccounts(): Promise<void> {
  accounts.value = await accountingApi.moneyAccounts().catch(() => [])
}
watch(filters, () => load())
onMounted(() => {
  void load()
  void loadAccounts()
  void loadBranches()
})

const accountName = (a: { code: string; name_en: string; name_ar: string | null }) => `${a.code} · ${local(a.name_en, a.name_ar)}`

const open = ref(false)
const blank = () => ({
  date: today(),
  from_account_id: '',
  to_account_id: '',
  amount: '',
  fee: '',
  fee_vat: '',
  branch_id: '',
  reference: '',
  notes: '',
})
const form = reactive(blank())
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const received = computed(() => (Number(form.amount) || 0) - (Number(form.fee) || 0))
const held = (id: string) => accounts.value.find((a) => a.id === id)

function start(): void {
  Object.assign(form, blank())
  const bank = accounts.value.find((a) => a.key === 'bank')
  if (bank) form.to_account_id = bank.id
  errors.value = {}
  open.value = true
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  // Number inputs can hand back numbers: read every field as text.
  const text = (v: string | number | null | undefined) => String(v ?? '').trim()
  const nul = (v: string | number | null | undefined) => text(v) || null
  try {
    const transfer = await accountingApi.createTransfer({
      date: form.date,
      from_account_id: form.from_account_id,
      to_account_id: form.to_account_id,
      amount: text(form.amount),
      fee: text(form.fee) || '0',
      fee_vat: text(form.fee_vat) || '0',
      branch_id: form.branch_id || null,
      reference: nul(form.reference),
      notes: nul(form.notes),
    })
    toast.success(t('accounting.transfers.recorded', { code: transfer.code }))
    open.value = false
    await Promise.all([load(), loadAccounts()])
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) errors.value = fields
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function cancel(transfer: MoneyTransfer): Promise<void> {
  if (!(await ask.confirm(t('accounting.transfers.cancel_confirm', { code: transfer.code })))) return
  try {
    await accountingApi.cancelTransfer(transfer.id)
    toast.success(t('accounting.transfers.cancelled_done', { code: transfer.code }))
    await Promise.all([load(page.value?.current_page ?? 1), loadAccounts()])
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template v-if="canManage" #actions>
        <AppButton variant="primary" :icon="Plus" @click="start">{{ t('accounting.transfers.new') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-test="money-accounts">
      <button
        v-for="a in accounts"
        :key="a.id"
        type="button"
        class="min-w-0 rounded-xl border bg-surface p-3 text-start transition hover:border-primary"
        :class="filters.account_id === a.id ? 'border-primary' : 'border-line'"
        @click="filters.account_id = filters.account_id === a.id ? '' : a.id"
      >
        <div class="truncate text-xs text-ink-soft" :title="accountName(a)">{{ accountName(a) }}</div>
        <div
          class="mt-1 text-base font-semibold tabular-nums sm:text-lg"
          :class="Number(a.balance) < 0 ? 'text-danger' : 'text-ink'"
          dir="ltr"
        >
          {{ amount(a.balance) }}
        </div>
      </button>
    </div>

    <AppCard class="mb-4">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.account') }}</span>
          <select v-model="filters.account_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('accounting.all') }}</option>
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ accountName(a) }}</option>
          </select>
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.transfers.status') }}</span>
          <select v-model="filters.status" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('accounting.all') }}</option>
            <option value="posted">{{ t('accounting.transfers.posted') }}</option>
            <option value="cancelled">{{ t('accounting.transfers.cancelled') }}</option>
          </select>
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.transfers.from_date') }}</span>
          <input v-model="filters.from" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.transfers.to_date') }}</span>
          <input v-model="filters.to" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <ListPager v-if="page && page.total" class="ms-auto" :meta="page" @change="(p, n) => ((perPage = n), load(p))" />
      </div>
    </AppCard>

    <AppCard :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="code" :label="t('accounting.transfers.code')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="date" :label="t('accounting.date')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.transfers.from_to') }}</th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="amount" :label="t('accounting.amount')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="fee" :label="t('accounting.transfers.fee')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="received" :label="t('accounting.transfers.received')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="reference" :label="t('accounting.transfers.reference')" />
              </th>
              <th class="px-4 py-3" />
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="tr in page?.data ?? []" :key="tr.id" :class="tr.status === 'cancelled' ? 'opacity-60' : ''">
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">
                {{ tr.code }}
                <AppBadge v-if="tr.status === 'cancelled'" tone="danger" class="ms-1">{{ t('accounting.transfers.cancelled') }}</AppBadge>
              </td>
              <td class="px-4 py-2.5 whitespace-nowrap" dir="ltr">{{ tr.date }}</td>
              <td class="min-w-64 px-4 py-2.5">
                <span class="inline-flex flex-wrap items-center gap-1.5">
                  <span>{{ accountName(tr.from_account) }}</span>
                  <ArrowRight class="size-3.5 text-subtle rtl:rotate-180" />
                  <span>{{ accountName(tr.to_account) }}</span>
                </span>
                <div v-if="tr.notes" class="mt-0.5 text-xs text-muted">{{ tr.notes }}</div>
              </td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(tr.amount) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums text-muted">{{ amount(tr.fee, true) }}</td>
              <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ amount(tr.received) }}</td>
              <td class="px-4 py-2.5 text-xs" dir="ltr">{{ tr.reference || '—' }}</td>
              <td class="px-4 py-2.5 text-end">
                <AppButton v-if="canManage && tr.status === 'posted'" size="sm" variant="ghost" :icon="Ban" @click="cancel(tr)">
                  {{ t('accounting.transfers.cancel') }}
                </AppButton>
              </td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="8" class="px-4 py-10 text-center text-ink-soft">{{ t('accounting.transfers.empty') }}</td>
            </tr>
            <tr v-if="loading && !page?.data.length">
              <td colspan="8" class="py-10 text-center"><AppSpinner /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <AppDialog v-model:open="open" :title="t('accounting.transfers.new')" size="lg">
      <p class="mb-4 text-sm text-ink-soft">{{ t('accounting.transfers.hint') }}</p>
      <form id="transfer-form" class="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" @submit.prevent="save">
        <label class="grid gap-1.5">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.transfers.from') }} <span class="text-danger">*</span></span>
          <select
            v-model="form.from_account_id"
            name="from_account_id"
            class="h-10 w-full min-w-0 truncate rounded-lg border bg-surface px-3 text-sm"
            :class="errors.from_account_id ? 'border-danger' : 'border-line'"
          >
            <option value="">{{ t('accounting.pick_account') }}</option>
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ accountName(a) }} ({{ amount(a.balance) }})</option>
          </select>
          <span v-if="errors.from_account_id" class="text-xs text-danger">{{ errors.from_account_id }}</span>
        </label>
        <label class="grid gap-1.5">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.transfers.to') }} <span class="text-danger">*</span></span>
          <select
            v-model="form.to_account_id"
            name="to_account_id"
            class="h-10 w-full min-w-0 truncate rounded-lg border bg-surface px-3 text-sm"
            :class="errors.to_account_id ? 'border-danger' : 'border-line'"
          >
            <option value="">{{ t('accounting.pick_account') }}</option>
            <option v-for="a in accounts" :key="a.id" :value="a.id" :disabled="a.id === form.from_account_id">
              {{ accountName(a) }} ({{ amount(a.balance) }})
            </option>
          </select>
          <span v-if="errors.to_account_id" class="text-xs text-danger">{{ errors.to_account_id }}</span>
        </label>
        <AppInput
          v-model="form.amount"
          name="amount"
          type="number"
          step="0.01"
          min="0"
          :label="t('accounting.transfers.amount_moved')"
          :error="errors.amount"
          :hint="
            form.from_account_id ? t('accounting.transfers.holds', { amount: amount(held(form.from_account_id)?.balance) }) : undefined
          "
          required
          dir="ltr"
        />
        <AppInput
          v-model="form.fee"
          name="fee"
          type="number"
          step="0.01"
          min="0"
          :label="t('accounting.transfers.fee')"
          :error="errors.fee"
          :hint="t('accounting.transfers.fee_hint')"
          dir="ltr"
        />
        <AppInput
          v-if="Number(form.fee) > 0"
          v-model="form.fee_vat"
          name="fee_vat"
          type="number"
          step="0.01"
          min="0"
          :label="t('accounting.transfers.fee_vat')"
          :error="errors.fee_vat"
          :hint="t('accounting.transfers.fee_vat_hint')"
          dir="ltr"
        />
        <AppInput v-model="form.date" name="date" type="date" :max="today()" :label="t('accounting.date')" :error="errors.date" required />
        <label class="grid gap-1.5">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.branch') }}</span>
          <select v-model="form.branch_id" class="h-10 rounded-lg border border-line bg-surface px-3 text-sm">
            <option value="">{{ t('accounting.no_branch') }}</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
          </select>
        </label>
        <AppInput
          v-model="form.reference"
          name="reference"
          :label="t('accounting.transfers.reference')"
          :error="errors.reference"
          :hint="t('accounting.transfers.reference_hint')"
          dir="ltr"
        />
        <div class="grid content-center rounded-lg bg-surface-muted px-4 py-3 text-sm" data-test="transfer-received">
          <span class="text-ink-soft">{{ t('accounting.transfers.received') }}</span>
          <span class="text-lg font-semibold tabular-nums" dir="ltr">{{ amount(received) }}</span>
        </div>
        <AppTextarea v-model="form.notes" :label="t('accounting.transfers.notes')" :error="errors.notes" class="sm:col-span-2" />
      </form>
      <template #footer>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" type="submit" form="transfer-form" :loading="saving">{{ t('accounting.transfers.record') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
