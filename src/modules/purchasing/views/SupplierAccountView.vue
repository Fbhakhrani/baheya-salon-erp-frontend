<script setup lang="ts">
import { Banknote, Undo2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { today, useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type OpenItems, type StatementLine } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import SupplierBankCard from '../components/SupplierBankCard.vue'
import { money2 } from '@/app/money'
import { formErrors, useSuppliers } from '../shared'

/**
 * A supplier's account: what is owed bill by bill, advances and debit notes waiting to be set
 * against bills, and the statement with its running balance.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount, inCurrency } = useBooks()
const { suppliers, load: loadSuppliers } = useSuppliers()

const supplierId = ref(String(route.query.supplier ?? ''))
const period = reactive({ from: '', to: '' })
const open = ref<OpenItems | null>(null)
const statement = ref<{ opening: string; closing: string; lines: StatementLine[] } | null>(null)
const loading = ref(false)
/** The credit being set against a bill: an advance (payment) or a debit note. */
const applying = reactive({ kind: '', id: '', code: '', free: 0, bill: '', amount: '' })
const saving = ref(false)

const credits = computed(() => [
  ...(open.value?.advances ?? []).map((a) => ({
    kind: 'payment' as const,
    id: a.id,
    code: a.code,
    date: a.date,
    free: a.free,
    currency: a.currency,
  })),
  ...(open.value?.debit_notes ?? []).map((n) => ({
    kind: 'note' as const,
    id: n.id,
    code: n.code,
    date: n.date,
    free: n.balance,
    currency: n.currency,
  })),
])

async function load(): Promise<void> {
  if (!supplierId.value) {
    open.value = null
    statement.value = null
    return
  }
  loading.value = true
  try {
    const [items, lines] = await Promise.all([
      purchasingApi.openItems(supplierId.value),
      purchasingApi.statement(supplierId.value, { from: period.from, to: period.to }),
    ])
    open.value = items
    statement.value = lines
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadSuppliers()
  void load()
})
watch(supplierId, (id) => {
  void router.replace({ query: id ? { supplier: id } : {} })
  applying.kind = ''
  void load()
})
watch(period, () => load())

function startApply(c: (typeof credits.value)[number]): void {
  const first = open.value?.bills[0]
  Object.assign(applying, {
    kind: c.kind,
    id: c.id,
    code: c.code,
    free: Number(c.free),
    bill: first?.id ?? '',
    amount: money2(Math.min(Number(c.free), Number(first?.balance ?? 0))),
  })
}
watch(
  () => applying.bill,
  (id) => {
    const bill = open.value?.bills.find((b) => b.id === id)
    if (bill) applying.amount = money2(Math.min(applying.free, Number(bill.balance)))
  },
)

async function apply(): Promise<void> {
  saving.value = true
  try {
    await purchasingApi.applyCredit(applying.bill, {
      ...(applying.kind === 'payment' ? { supplier_payment_id: applying.id } : { debit_note_id: applying.id }),
      amount: money2(applying.amount),
    })
    toast.success(t('purchasing.account.applied', { code: applying.code }))
    applying.kind = ''
    await load()
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

function rowLink(line: StatementLine) {
  if (line.type === 'payment') return { name: 'purchasing.payment', params: { id: line.id } }
  if (line.type === 'bill' || line.type === 'debit_note') return { name: 'accounting.bill', params: { id: line.id } }
  return null
}
</script>

<template>
  <div>
    <PageHeader :title="t('purchasing.account.title')" :subtitle="t('purchasing.account.intro')">
      <template v-if="supplierId" #actions>
        <AppButton
          v-if="session.can('purchasing.order')"
          :icon="Undo2"
          :to="{ name: 'purchasing.return', query: { supplier: supplierId } }"
        >
          {{ t('purchasing.tabs.return') }}
        </AppButton>
        <AppButton
          v-if="session.can('purchasing.pay')"
          variant="primary"
          :icon="Banknote"
          :to="{ name: 'purchasing.payment.create', query: { supplier: supplierId } }"
        >
          {{ t('purchasing.payments.new') }}
        </AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <AppCard class="mb-4">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <label class="grid gap-1" style="min-width: 16rem">
          <span class="text-xs text-ink-soft">{{ t('purchasing.supplier') }}</span>
          <select v-model="supplierId" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('purchasing.choose_supplier') }}</option>
            <option v-for="s in suppliers" :key="s.id" :value="s.id">{{ local(s.name_en, s.name_ar) }}</option>
          </select>
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
          <input v-model.lazy="period.from" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
          <input v-model.lazy="period.to" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <div v-if="open" class="ms-auto text-end">
          <p class="text-xs text-muted">
            {{ Number(open.balance) < 0 ? t('purchasing.account.in_credit') : t('purchasing.account.owed') }}
          </p>
          <p class="text-2xl font-semibold tabular-nums" :class="Number(open.balance) > 0 ? 'text-danger' : 'text-success'">
            {{ amount(Math.abs(Number(open.balance))) }}
          </p>
        </div>
      </div>
    </AppCard>

    <div v-if="loading && !open" class="py-10 text-center"><AppSpinner /></div>
    <p v-else-if="!supplierId" class="py-10 text-center text-muted">{{ t('purchasing.account.pick') }}</p>

    <div v-else-if="open" class="grid gap-6 lg:grid-cols-2">
      <SupplierBankCard :supplier-id="supplierId" class="lg:col-span-2" />
      <AppCard :title="t('purchasing.payments.open_bills')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.bill') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.due') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.total') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.owed') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="b in open.bills" :key="b.id">
              <td class="px-4 py-2.5">
                <!-- Each code in its own box: in Arabic two Latin codes side by side would run together. -->
                <span class="inline-flex flex-wrap items-baseline gap-x-2">
                  <RouterLink
                    :to="{ name: 'accounting.bill', params: { id: b.id } }"
                    class="font-mono text-xs text-primary hover:underline"
                    dir="ltr"
                    >{{ b.code }}</RouterLink
                  >
                  <span v-if="b.number" class="font-mono text-xs text-muted" dir="ltr">{{ b.number }}</span>
                </span>
              </td>
              <td class="px-4 py-2.5" :class="b.due_date && b.due_date < today() ? 'font-medium text-danger' : ''">
                {{ b.due_date ? format.date(b.due_date) : '—' }}
              </td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ inCurrency(b.total, b.currency) }}</td>
              <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ inCurrency(b.balance, b.currency) }}</td>
            </tr>
            <tr v-if="!open.bills.length">
              <td colspan="4" class="px-4 py-6 text-center text-muted">{{ t('purchasing.payments.no_open') }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>

      <AppCard :title="t('purchasing.account.credits')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.code') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.date') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.account.free') }}</th>
              <th class="px-4 py-3" />
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <template v-for="c in credits" :key="c.id">
              <tr>
                <td class="px-4 py-2.5">
                  <span class="font-mono text-xs">{{ c.code }}</span>
                  <span class="ms-2 text-xs text-muted">{{
                    c.kind === 'payment' ? t('purchasing.payments.advance') : t('purchasing.debit_note')
                  }}</span>
                </td>
                <td class="px-4 py-2.5">{{ format.date(c.date) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ inCurrency(c.free, c.currency) }}</td>
                <td class="px-4 py-2 text-end">
                  <AppButton
                    v-if="session.can('purchasing.pay') && open.bills.length"
                    size="sm"
                    :disabled="applying.id === c.id"
                    @click="startApply(c)"
                  >
                    {{ t('purchasing.account.set_against') }}
                  </AppButton>
                </td>
              </tr>
              <tr v-if="applying.id === c.id && applying.kind">
                <td colspan="4" class="bg-surface-muted/60 px-4 py-3">
                  <form class="flex flex-wrap items-end gap-2" @submit.prevent="apply">
                    <label class="grid gap-1 text-xs">
                      <span class="text-ink-soft">{{ t('purchasing.bill') }}</span>
                      <select v-model="applying.bill" class="h-9 rounded-lg border border-line bg-surface px-2 text-sm">
                        <option v-for="b in open.bills" :key="b.id" :value="b.id">
                          {{ b.code }} · {{ inCurrency(b.balance, b.currency) }}
                        </option>
                      </select>
                    </label>
                    <label class="grid gap-1 text-xs">
                      <span class="text-ink-soft">{{ t('purchasing.amount') }}</span>
                      <input
                        v-model="applying.amount"
                        type="number"
                        min="0"
                        step="0.01"
                        dir="ltr"
                        class="h-9 w-28 rounded-lg border border-line px-2 text-sm"
                      />
                    </label>
                    <AppButton type="submit" size="sm" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
                    <AppButton size="sm" variant="ghost" @click="applying.kind = ''">{{ t('common.cancel') }}</AppButton>
                  </form>
                </td>
              </tr>
            </template>
            <tr v-if="!credits.length">
              <td colspan="4" class="px-4 py-6 text-center text-muted">{{ t('purchasing.account.no_credits') }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>

      <AppCard v-if="statement" :title="t('purchasing.account.statement')" :padded="false" class="lg:col-span-2">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.date') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.account.document') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.code') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.reference') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.account.charged') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.account.paid') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.account.balance') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-if="period.from" class="text-muted">
                <td colspan="6" class="px-4 py-2.5">{{ t('purchasing.account.opening') }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(statement.opening) }}</td>
              </tr>
              <tr v-for="line in statement.lines" :key="line.type + line.id">
                <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(line.date) }}</td>
                <td class="px-4 py-2.5">{{ t(`purchasing.account.types.${line.type}`) }}</td>
                <td class="px-4 py-2.5">
                  <RouterLink v-if="rowLink(line)" :to="rowLink(line)!" class="font-mono text-xs text-primary hover:underline">{{
                    line.code
                  }}</RouterLink>
                  <span v-else class="font-mono text-xs">{{ line.code }}</span>
                </td>
                <td class="px-4 py-2.5 font-mono text-xs">
                  {{ line.reference || '—' }}
                  <span v-if="line.currency && line.currency !== 'SAR'" class="ms-1 font-sans text-muted" dir="ltr">
                    ({{ inCurrency(Math.abs(Number(line.amount_currency)), line.currency) }})</span
                  >
                </td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ Number(line.amount) > 0 ? amount(line.amount) : '' }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ Number(line.amount) < 0 ? amount(-Number(line.amount)) : '' }}</td>
                <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ amount(line.balance) }}</td>
              </tr>
              <tr v-if="!statement.lines.length">
                <td colspan="7" class="px-4 py-6 text-center text-muted">{{ t('purchasing.account.no_lines') }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="border-t border-line font-semibold">
                <td colspan="6" class="px-4 py-3">{{ t('purchasing.account.closing') }}</td>
                <td class="px-4 py-3 text-end tabular-nums">{{ amount(statement.closing) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </AppCard>
    </div>
  </div>
</template>
