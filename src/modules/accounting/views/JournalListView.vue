<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { NotebookPen, Search } from 'lucide-vue-next'
import { onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import AccountSelect from '../components/AccountSelect.vue'
import { accountingApi, type Account, type JournalEntry, type Paged } from '../api'
import { monthStart, today, useBooks } from '../shared'

/** Every journal entry: the automatic ones from sales, payroll and stock, and those entered by hand. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { local, amount } = useBooks()

const filters = reactive({
  sort: '',
  from: String(route.query.from ?? monthStart()),
  to: String(route.query.to ?? today()),
  kind: String(route.query.kind ?? ''),
  source_type: String(route.query.source_type ?? ''),
  account_id: (route.query.account_id as string | undefined) ?? null,
  q: String(route.query.q ?? ''),
})
const page = ref<Paged<JournalEntry> | null>(null)
const loading = ref(false)
const accounts = ref<Account[]>([])
const perPage = ref(50)

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await accountingApi.journals({ ...filters, page: pageNo, per_page: perPage.value })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}

watch(filters, () => {
  void router.replace({ query: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) })
  void load()
})
onMounted(async () => {
  void load()
  accounts.value = await accountingApi.accounts().catch(() => [])
})

const sources = [
  'invoice',
  'shift',
  'cash_movement',
  'payroll_run',
  'payroll_payment',
  'loan',
  'loan_repayment',
  'stock_document',
  'material_issue',
  'custody_return',
  'bill',
  'bill_payment',
  'supplier_payment',
  'landed_cost',
  'expense_claim',
  'expense_payment',
  'fx_revaluation',
  'fx_revaluation_reversal',
  'money_transfer',
  'compensation',
  'branch_move',
  'branch_settlement',
]
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template v-if="session.can('accounting.manage')" #actions>
        <AppButton variant="primary" :icon="NotebookPen" :to="{ name: 'accounting.journal.create' }">{{
          t('accounting.journals.new')
        }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <AppCard class="mb-4">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
          <input v-model.lazy="filters.from" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
          <input v-model.lazy="filters.to" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.journals.kind') }}</span>
          <select v-model="filters.kind" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('accounting.all') }}</option>
            <option v-for="k in ['auto', 'manual', 'opening', 'reversal']" :key="k" :value="k">{{ t(`accounting.kinds.${k}`) }}</option>
          </select>
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.journals.source') }}</span>
          <select v-model="filters.source_type" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('accounting.all') }}</option>
            <option v-for="s in sources" :key="s" :value="s">{{ t(`accounting.sources.${s}`) }}</option>
          </select>
        </label>
        <label class="grid gap-1" style="min-width: 14rem">
          <span class="text-xs text-ink-soft">{{ t('accounting.account') }}</span>
          <AccountSelect v-model="filters.account_id" :accounts="accounts" :placeholder="t('accounting.all')" />
        </label>
        <label class="relative grid flex-1 gap-1" style="min-width: 12rem">
          <span class="text-xs text-ink-soft">{{ t('common.search') }}</span>
          <Search class="pointer-events-none absolute start-3 bottom-3 size-4 text-subtle" />
          <input
            v-model.lazy="filters.q"
            type="search"
            class="h-10 rounded-lg border border-line bg-surface ps-9 pe-3"
            :placeholder="t('accounting.journals.search')"
          />
        </label>
      </div>
    </AppCard>

    <AppCard :padded="false">
      <div class="flex items-center justify-end border-b border-line px-4 py-2">
        <ListPager v-if="page && page.total" :meta="page" @change="(p, n) => ((perPage = n), load(p))" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="date" :label="t('accounting.date')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="code" :label="t('accounting.journals.code')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="source" :label="t('accounting.journals.source')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="reference" :label="t('accounting.journals.reference')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="memo" :label="t('accounting.journals.memo')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="branch" :label="t('accounting.branch')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="amount" :label="t('accounting.amount')" />
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="e in page?.data ?? []"
              :key="e.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              :class="e.reversed_by_id || e.reverses_id ? 'text-muted' : ''"
              @click="router.push({ name: 'accounting.journal', params: { id: e.id } })"
            >
              <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(e.date) }}</td>
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ e.code }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">
                {{ e.source_type ? t(`accounting.sources.${e.source_type}`) : t(`accounting.kinds.${e.kind}`) }}
                <span v-if="e.reversed_by_id" class="ms-1 text-xs">({{ t('accounting.journals.reversed') }})</span>
              </td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ e.reference || '—' }}</td>
              <td class="max-w-xs truncate px-4 py-2.5">{{ e.memo || '—' }}</td>
              <td class="px-4 py-2.5">{{ e.branch ? local(e.branch.name_en, e.branch.name_ar) : '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(e.total) }}</td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="7" class="px-4 py-10 text-center text-ink-soft">{{ t('accounting.journals.empty') }}</td>
            </tr>
            <tr v-if="loading && !page?.data.length">
              <td colspan="7" class="py-10 text-center"><AppSpinner /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </div>
</template>
