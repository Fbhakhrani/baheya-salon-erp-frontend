<script setup lang="ts">
import { ArrowRight, Ban, Landmark } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import SettleOwedDialog from '../components/SettleOwedDialog.vue'
import { accountingApi, type BranchBalance, type BranchMove, type BranchOwed, type BranchSettlement, type MoneyAccount } from '../api'
import { fieldErrors, today, useBooks } from '../shared'

/**
 * Services paid at one branch and given at another. When a moved service is done, its income and
 * staff commission move to the branch that gave it (its materials are issued there); only the
 * invoice and its VAT stay. The selling branch owes the other the income before VAT. Accounting ticks the
 * services between two branches, makes the bank transfer in the bank portal for what is owed
 * after netting both ways, and records it here: the books follow.
 */
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const { local, amount } = useBooks()
const canManage = computed(() => session.can('accounting.manage'))

const tab = ref<'open' | 'settled' | 'settlements'>('open')
const filters = reactive({ branch_id: '', from: '', to: '' })
const moves = ref<BranchMove[]>([])
const summary = ref<BranchBalance[]>([])
/** What the branches owe each other in the books, from every source (stock, payroll, prepaid sales, payments). */
const books = ref<BranchOwed[]>([])
const settling = ref<BranchOwed | null>(null)
const settlingOpen = ref(false)
function settleOwed(owed: BranchOwed): void {
  settling.value = owed
  settlingOpen.value = true
}
const branches = ref<{ id: string; name_en: string; name_ar: string | null }[]>([])
const settlements = ref<BranchSettlement[]>([])
const accounts = ref<MoneyAccount[]>([])
const loading = ref(false)
const picked = ref<Set<string>>(new Set())

const branchName = (id: string) => {
  const b = branches.value.find((x) => x.id === id)
  return b ? local(b.name_en, b.name_ar) : ''
}
const accountName = (id: string) => {
  const a = accounts.value.find((x) => x.id === id)
  return a ? `${a.code} · ${local(a.name_en, a.name_ar)}` : ''
}

async function load(): Promise<void> {
  loading.value = true
  try {
    if (tab.value === 'settlements') {
      settlements.value = await accountingApi.branchSettlements()
    } else {
      const result = await accountingApi.branchMoves({ ...filters, status: tab.value })
      moves.value = result.data
      summary.value = result.summary
      books.value = result.books ?? []
      branches.value = result.branches
    }
    picked.value = new Set([...picked.value].filter((id) => moves.value.some((m) => m.id === id && !m.settlement_id)))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
watch([tab, filters], () => void load())
onMounted(async () => {
  await load()
  accounts.value = await accountingApi.moneyAccounts().catch(() => [])
  if (!branches.value.length) branches.value = (await accountingApi.branchMoves({ status: 'all' }).catch(() => null))?.branches ?? []
})

/** Only services between the same two branches can be settled together. */
const pair = computed(() => {
  const chosen = moves.value.filter((m) => picked.value.has(m.id))
  if (!chosen.length) return null
  const ids = [...new Set(chosen.flatMap((m) => [m.from_branch_id, m.to_branch_id]))]
  if (ids.length !== 2) return { valid: false as const }
  const [a, b] = ids as [string, string]
  const owes = (from: string) => chosen.filter((m) => m.from_branch_id === from).reduce((s, m) => s + Number(m.amount), 0)
  const net = owes(a) - owes(b)
  return {
    valid: true as const,
    payer: net >= 0 ? a : b,
    payee: net >= 0 ? b : a,
    net: Math.abs(net),
    count: chosen.length,
    aOwes: owes(a),
    bOwes: owes(b),
    a,
    b,
  }
})
const pickable = (m: BranchMove) => !m.settlement_id
function toggle(m: BranchMove): void {
  const next = new Set(picked.value)
  if (next.has(m.id)) next.delete(m.id)
  else next.add(m.id)
  picked.value = next
}
/** Ticks every open service between a pair of branches. */
function pickPair(p: BranchBalance): void {
  picked.value = new Set(
    moves.value
      .filter((m) => !m.settlement_id && [m.from_branch_id, m.to_branch_id].sort().join('|') === [p.branch_a, p.branch_b].sort().join('|'))
      .map((m) => m.id),
  )
}

const open = ref(false)
const form = reactive({ date: today(), from_account_id: '', to_account_id: '', reference: '', notes: '' })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

function start(): void {
  if (!pair.value?.valid) return
  const bank = accounts.value.find((a) => a.key === 'bank')?.id ?? ''
  Object.assign(form, { date: today(), from_account_id: bank, to_account_id: bank, reference: '', notes: '' })
  errors.value = {}
  open.value = true
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const s = await accountingApi.settleBranches({
      move_ids: [...picked.value],
      date: form.date,
      from_account_id: form.from_account_id || null,
      to_account_id: form.to_account_id || null,
      reference: form.reference.trim() || null,
      notes: form.notes.trim() || null,
    })
    toast.success(t('branch_settlements.recorded', { code: s.code }))
    open.value = false
    picked.value = new Set()
    await load()
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) errors.value = fields
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function cancel(s: BranchSettlement): Promise<void> {
  if (!(await ask.confirm(t('branch_settlements.cancel_confirm', { code: s.code })))) return
  try {
    await accountingApi.cancelBranchSettlement(s.id)
    toast.success(t('branch_settlements.cancelled_done', { code: s.code }))
    await load()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')" :subtitle="t('branch_settlements.subtitle')" />
    <AccountingTabs />

    <!-- What the branches owe each other in the books -->
    <section v-if="books.length && tab !== 'settlements'" class="mb-4">
      <h2 class="mb-1 text-sm font-semibold">{{ t('branch_settlements.books_title') }}</h2>
      <p class="mb-2 text-xs text-muted">{{ t('branch_settlements.books_hint') }}</p>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <AppCard v-for="o in books" :key="o.payer + o.payee">
          <p class="flex items-center gap-1.5 text-sm font-medium">
            {{ branchName(o.payer) }} <ArrowRight class="size-4 text-muted rtl:rotate-180" /> {{ branchName(o.payee) }}
          </p>
          <p class="mt-1 text-2xl font-semibold tabular-nums" dir="ltr">{{ amount(o.net) }}</p>
          <AppButton v-if="canManage" size="sm" class="mt-3" :icon="Landmark" @click="settleOwed(o)">{{
            t('branch_settlements.settle_owed')
          }}</AppButton>
        </AppCard>
      </div>
    </section>

    <!-- What the branches owe each other for services given elsewhere -->
    <h2 v-if="summary.length" class="mb-2 text-sm font-semibold">{{ t('branch_settlements.services_title') }}</h2>
    <div v-if="summary.length" class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <AppCard v-for="p in summary" :key="p.branch_a + p.branch_b">
        <p class="flex items-center gap-1.5 text-sm font-medium">
          {{ branchName(p.payer) }} <ArrowRight class="size-4 text-muted rtl:rotate-180" /> {{ branchName(p.payee) }}
        </p>
        <p class="mt-1 text-2xl font-semibold tabular-nums" dir="ltr">{{ amount(p.net) }}</p>
        <p class="text-xs text-muted">
          {{
            t('branch_settlements.pair_detail', {
              a: branchName(p.branch_a),
              aOwes: amount(p.a_owes),
              b: branchName(p.branch_b),
              bOwes: amount(p.b_owes),
              count: p.count,
            })
          }}
        </p>
        <AppButton v-if="canManage && tab === 'open'" size="sm" class="mt-3" @click="pickPair(p)">{{
          t('branch_settlements.pick_all')
        }}</AppButton>
      </AppCard>
    </div>

    <div class="mb-3 flex flex-wrap items-center gap-2">
      <div class="flex gap-1 rounded-lg border border-line bg-surface p-1" role="tablist">
        <button
          v-for="k in ['open', 'settled', 'settlements'] as const"
          :key="k"
          type="button"
          role="tab"
          :aria-selected="tab === k"
          class="rounded-md px-3 py-1.5 text-sm"
          :class="tab === k ? 'bg-primary text-white' : 'text-muted hover:text-ink'"
          @click="tab = k"
        >
          {{ t(`branch_settlements.tab_${k}`) }}
        </button>
      </div>
      <template v-if="tab !== 'settlements'">
        <select
          v-model="filters.branch_id"
          class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
          :aria-label="t('accounting.branch')"
        >
          <option value="">{{ t('branch_settlements.all_branches') }}</option>
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
        </select>
        <input
          v-model="filters.from"
          type="date"
          dir="ltr"
          class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
          :aria-label="t('bookings.from')"
        />
        <input
          v-model="filters.to"
          type="date"
          dir="ltr"
          class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
          :aria-label="t('bookings.to')"
        />
      </template>
      <AppSpinner v-if="loading" class="size-4 text-muted" />
    </div>

    <!-- The ticked services and what to send -->
    <div
      v-if="canManage && tab === 'open' && pair"
      class="sticky top-2 z-20 mb-3 flex flex-wrap items-center gap-3 rounded-(--radius-card) border border-primary bg-primary-soft px-4 py-3 text-sm"
    >
      <template v-if="pair.valid">
        <span>{{ t('branch_settlements.picked', { count: pair.count }) }}</span>
        <span class="font-medium">
          {{
            pair.net > 0
              ? t('branch_settlements.to_send', { from: branchName(pair.payer), to: branchName(pair.payee), amount: amount(pair.net) })
              : t('branch_settlements.nothing_to_send')
          }}
        </span>
        <AppButton class="ms-auto" variant="primary" :icon="Landmark" @click="start">{{ t('branch_settlements.record') }}</AppButton>
      </template>
      <span v-else class="text-danger">{{ t('branch_settlements.same_pair') }}</span>
    </div>

    <AppCard v-if="tab !== 'settlements'" :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th v-if="canManage && tab === 'open'" class="w-10 px-4 py-3" />
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.service') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.client') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.paid_at') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.given_at') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.invoice') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('branch_settlements.income') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('branch_settlements.commission') }}</th>
              <th v-if="tab === 'settled'" class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.settlement') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="m in moves"
              :key="m.id"
              :class="picked.has(m.id) ? 'bg-primary-soft/40' : ''"
              @click="canManage && tab === 'open' && pickable(m) ? toggle(m) : undefined"
            >
              <td v-if="canManage && tab === 'open'" class="px-4 py-2.5">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :checked="picked.has(m.id)"
                  :aria-label="m.invoice_code"
                  @click.stop="toggle(m)"
                />
              </td>
              <td class="px-4 py-2.5 whitespace-nowrap tabular-nums" dir="ltr">{{ m.date }}</td>
              <td class="px-4 py-2.5">{{ local(m.service_en, m.service_ar) }}</td>
              <td class="px-4 py-2.5 text-ink-soft">{{ m.client }}</td>
              <td class="px-4 py-2.5">{{ branchName(m.from_branch_id) }}</td>
              <td class="px-4 py-2.5">{{ branchName(m.to_branch_id) }}</td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ m.invoice_code }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(m.amount) }}</td>
              <td class="px-4 py-2.5 text-end text-ink-soft tabular-nums">{{ amount(m.commission, true) }}</td>
              <td v-if="tab === 'settled'" class="px-4 py-2.5 font-mono text-xs">{{ m.settlement_code }}</td>
            </tr>
            <tr v-if="!loading && !moves.length">
              <td colspan="10" class="px-4 py-10 text-center text-ink-soft">
                {{ t(tab === 'open' ? 'branch_settlements.empty_open' : 'branch_settlements.empty') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <AppCard v-else :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.code') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.from_to') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.bank_accounts') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('accounting.amount') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.reference') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('branch_settlements.services') }}</th>
              <th class="w-24" />
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="s in settlements" :key="s.id" :class="s.status === 'cancelled' ? 'text-muted line-through' : ''">
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ s.code }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap tabular-nums" dir="ltr">{{ s.date }}</td>
              <td class="px-4 py-2.5">{{ branchName(s.from_branch_id) }} → {{ branchName(s.to_branch_id) }}</td>
              <td class="px-4 py-2.5 text-xs text-ink-soft">{{ accountName(s.from_account_id) }} → {{ accountName(s.to_account_id) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(s.amount) }}</td>
              <td class="px-4 py-2.5">{{ s.reference || '' }}</td>
              <td class="px-4 py-2.5 tabular-nums">{{ s.moves }}</td>
              <td class="px-4 py-2.5 text-end">
                <AppBadge v-if="s.status === 'cancelled'" tone="neutral">{{ t('branch_settlements.cancelled') }}</AppBadge>
                <button
                  v-else-if="canManage"
                  type="button"
                  class="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                  :title="t('branch_settlements.cancel')"
                  @click="cancel(s)"
                >
                  <Ban class="size-4" />
                </button>
              </td>
            </tr>
            <tr v-if="!loading && !settlements.length">
              <td colspan="8" class="px-4 py-10 text-center text-ink-soft">{{ t('branch_settlements.empty') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <SettleOwedDialog v-model:open="settlingOpen" :owed="settling" :accounts="accounts" :branch-name="branchName" @settled="load" />

    <AppDialog v-model:open="open" :title="t('branch_settlements.record')" size="lg">
      <template v-if="pair?.valid">
        <p class="mb-4 text-sm text-ink-soft">
          {{
            pair.net > 0
              ? t('branch_settlements.dialog_hint', { from: branchName(pair.payer), to: branchName(pair.payee), amount: amount(pair.net) })
              : t('branch_settlements.dialog_zero')
          }}
        </p>
        <form id="settle-form" class="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" @submit.prevent="save">
          <template v-if="pair.net > 0">
            <label class="grid gap-1.5">
              <span class="text-sm font-medium text-ink-soft">{{
                t('branch_settlements.from_bank', { branch: branchName(pair.payer) })
              }}</span>
              <select
                v-model="form.from_account_id"
                class="h-10 w-full min-w-0 truncate rounded-lg border bg-surface px-3 text-sm"
                :class="errors.from_account_id ? 'border-danger' : 'border-line'"
              >
                <option value="">{{ t('accounting.pick_account') }}</option>
                <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.code }} · {{ local(a.name_en, a.name_ar) }}</option>
              </select>
              <span v-if="errors.from_account_id" class="text-xs text-danger">{{ errors.from_account_id }}</span>
            </label>
            <label class="grid gap-1.5">
              <span class="text-sm font-medium text-ink-soft">{{
                t('branch_settlements.to_bank', { branch: branchName(pair.payee) })
              }}</span>
              <select
                v-model="form.to_account_id"
                class="h-10 w-full min-w-0 truncate rounded-lg border bg-surface px-3 text-sm"
                :class="errors.to_account_id ? 'border-danger' : 'border-line'"
              >
                <option value="">{{ t('accounting.pick_account') }}</option>
                <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.code }} · {{ local(a.name_en, a.name_ar) }}</option>
              </select>
            </label>
          </template>
          <AppInput v-model="form.date" type="date" :label="t('accounting.date')" :error="errors.date" required />
          <AppInput
            v-model="form.reference"
            :label="t('branch_settlements.reference')"
            :hint="t('branch_settlements.reference_hint')"
            :error="errors.reference"
            dir="ltr"
          />
          <AppTextarea v-model="form.notes" :label="t('accounting.transfers.notes')" :error="errors.notes" class="sm:col-span-2" />
          <p v-if="errors.move_ids" class="text-sm text-danger sm:col-span-2">{{ errors.move_ids }}</p>
        </form>
      </template>
      <template #footer>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" type="submit" form="settle-form" :loading="saving">{{ t('branch_settlements.record') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
