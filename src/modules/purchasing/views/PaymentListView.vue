<script setup lang="ts">
import { Banknote, Search } from 'lucide-vue-next'
import { onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type Paged, type SupplierPayment } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { useSuppliers } from '../shared'

/** Payments to suppliers, each settling one or more bills. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { local, amount } = useBooks()
const { suppliers, load: loadSuppliers } = useSuppliers()

const filters = reactive({
  supplier_id: String(route.query.supplier_id ?? ''),
  from: String(route.query.from ?? ''),
  to: String(route.query.to ?? ''),
  q: String(route.query.q ?? ''),
})
const page = ref<Paged<SupplierPayment> | null>(null)
const loading = ref(false)
const perPage = ref(50)

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await purchasingApi.payments({ ...filters, page: pageNo, per_page: perPage.value })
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
onMounted(() => {
  void load()
  void loadSuppliers()
})
</script>

<template>
  <div>
    <PageHeader :title="t('nav.purchasing')">
      <template v-if="session.can('purchasing.pay')" #actions>
        <AppButton variant="primary" :icon="Banknote" :to="{ name: 'purchasing.payment.create' }">{{
          t('purchasing.payments.new')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <AppCard class="mb-4">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('purchasing.supplier') }}</span>
          <select v-model="filters.supplier_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('common.all') }}</option>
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
            :placeholder="t('purchasing.payments.search')"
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
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.code') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.supplier') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.payments.paid_from') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.reference') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.amount') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.payments.advance') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="p in page?.data ?? []"
              :key="p.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              @click="router.push({ name: 'purchasing.payment', params: { id: p.id } })"
            >
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ p.code }}</td>
              <td class="px-4 py-2.5">{{ local(p.supplier.name_en, p.supplier.name_ar) }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(p.date) }}</td>
              <td class="px-4 py-2.5">{{ local(p.account.name_en, p.account.name_ar) }}</td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ p.reference || '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(p.amount) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">
                {{ amount(Number(p.amount) - Number(p.allocations_sum_amount ?? 0), true) }}
              </td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="7" class="px-4 py-10 text-center text-ink-soft">{{ t('purchasing.payments.empty') }}</td>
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
