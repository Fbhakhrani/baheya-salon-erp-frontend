<script setup lang="ts">
import { today } from '@/modules/accounting/shared'
import SortButton from '@/components/ui/SortButton.vue'
import { FilePlus2, Search } from 'lucide-vue-next'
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
import BillStatus from '../components/BillStatus.vue'
import { accountingApi, type Bill, type Paged, type Supplier } from '../api'
import { useBooks } from '../shared'

/** Supplier bills: drafts, what is still to pay, and what is overdue. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { local, amount, inCurrency } = useBooks()

const filters = reactive({
  sort: '',
  status: String(route.query.status ?? ''),
  supplier_id: String(route.query.supplier_id ?? ''),
  from: String(route.query.from ?? ''),
  to: String(route.query.to ?? ''),
  q: String(route.query.q ?? ''),
})
const page = ref<Paged<Bill> | null>(null)
const loading = ref(false)
const perPage = ref(50)
const suppliers = ref<Supplier[]>([])

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await accountingApi.bills({ ...filters, page: pageNo, per_page: perPage.value })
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
  suppliers.value = (await accountingApi.suppliers({ per_page: 200, all: 1 }).catch(() => null))?.data ?? []
})
const statuses = ['draft', 'unpaid', 'overdue', 'paid', 'cancelled']
const overdue = (b: Bill) => b.status === 'posted' && Number(b.paid) < Number(b.total) && !!b.due_date && b.due_date < today()
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template v-if="session.can('accounting.manage')" #actions>
        <AppButton variant="primary" :icon="FilePlus2" :to="{ name: 'accounting.bill.create' }">{{ t('accounting.bills.new') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <AppCard class="mb-4">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <div class="inline-flex flex-wrap rounded-lg border border-line p-0.5">
          <button
            v-for="s in ['', ...statuses]"
            :key="s"
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="filters.status === s ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'"
            @click="filters.status = s"
          >
            {{ s ? t(`accounting.bills.status.${s}`) : t('accounting.all') }}
          </button>
        </div>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('accounting.bills.supplier') }}</span>
          <select v-model="filters.supplier_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('accounting.all') }}</option>
            <option v-for="s in suppliers" :key="s.id" :value="s.id">{{ local(s.name_en, s.name_ar) }}</option>
          </select>
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
          <input v-model.lazy="filters.from" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
          <input v-model.lazy="filters.to" type="date" class="h-10 rounded-lg border border-line bg-surface px-3" />
        </label>
        <label class="relative grid flex-1 gap-1" style="min-width: 12rem">
          <span class="text-xs text-ink-soft">{{ t('common.search') }}</span>
          <Search class="pointer-events-none absolute start-3 bottom-3 size-4 text-subtle" />
          <input
            v-model.lazy="filters.q"
            type="search"
            class="h-10 rounded-lg border border-line bg-surface ps-9 pe-3"
            :placeholder="t('accounting.bills.search')"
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
                <SortButton v-model:sort="filters.sort" by="code" :label="t('accounting.bills.code')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="supplier" :label="t('accounting.bills.supplier')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="number" :label="t('accounting.bills.number')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="bill_date" :label="t('accounting.bills.bill_date')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="due_date" :label="t('accounting.bills.due_date')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="total" :label="t('accounting.total')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="to_pay" :label="t('accounting.bills.to_pay')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="status" :label="t('common.status')" />
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="b in page?.data ?? []"
              :key="b.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              @click="router.push({ name: 'accounting.bill', params: { id: b.id } })"
            >
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ b.code }}</td>
              <td class="px-4 py-2.5">{{ local(b.supplier.name_en, b.supplier.name_ar) }}</td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ b.number || '—' }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(b.bill_date) }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap" :class="overdue(b) ? 'font-medium text-danger' : ''">
                {{ format.date(b.due_date) }}
              </td>
              <td class="px-4 py-2.5 text-end tabular-nums">
                {{ amount(b.total) }}<span v-if="b.currency && b.currency !== 'SAR'" class="ms-1 text-xs text-muted">{{ b.currency }}</span>
              </td>
              <td class="px-4 py-2.5 text-end tabular-nums">
                {{ b.status === 'posted' ? inCurrency(Number(b.total) - Number(b.paid), b.currency, true) : '—' }}
              </td>
              <td class="px-4 py-2.5"><BillStatus :bill="b" /></td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="8" class="px-4 py-10 text-center text-ink-soft">{{ t('accounting.bills.empty') }}</td>
            </tr>
            <tr v-if="loading && !page?.data.length">
              <td colspan="8" class="py-10 text-center"><AppSpinner /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </div>
</template>
