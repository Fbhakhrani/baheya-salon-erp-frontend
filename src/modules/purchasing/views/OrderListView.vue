<script setup lang="ts">
import { FilePlus2, Search } from 'lucide-vue-next'
import { onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type Paged, type PurchaseOrder } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { orderTone, useSuppliers } from '../shared'

/** Purchase orders: drafts to approve, what is still to come, and what has arrived. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { local, amount } = useBooks()
const { suppliers, load: loadSuppliers } = useSuppliers()

const filters = reactive({
  status: String(route.query.status ?? ''),
  supplier_id: String(route.query.supplier_id ?? ''),
  q: String(route.query.q ?? ''),
})
const page = ref<Paged<PurchaseOrder> | null>(null)
const loading = ref(false)
const perPage = ref(50)
const statuses = [
  { key: 'open', value: 'draft,approved,partial' },
  { key: 'draft', value: 'draft' },
  { key: 'approved', value: 'approved,partial' },
  { key: 'received', value: 'received,closed' },
  { key: 'cancelled', value: 'cancelled' },
]

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await purchasingApi.orders({ ...filters, page: pageNo, per_page: perPage.value })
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
    <PageHeader :title="t('nav.purchasing')" :subtitle="t('purchasing.intro')">
      <template v-if="session.can('purchasing.order')" #actions>
        <AppButton variant="primary" :icon="FilePlus2" :to="{ name: 'purchasing.order.create' }">{{
          t('purchasing.orders.new')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <AppCard class="mb-4">
      <div class="flex flex-wrap items-end gap-3 text-sm">
        <div class="inline-flex flex-wrap rounded-lg border border-line p-0.5">
          <button
            v-for="s in [{ key: 'all', value: '' }, ...statuses]"
            :key="s.key"
            type="button"
            class="rounded-md px-3 py-1.5"
            :class="filters.status === s.value ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'"
            @click="filters.status = s.value"
          >
            {{ t(`purchasing.orders.filter.${s.key}`) }}
          </button>
        </div>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('purchasing.supplier') }}</span>
          <select v-model="filters.supplier_id" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option value="">{{ t('common.all') }}</option>
            <option v-for="s in suppliers" :key="s.id" :value="s.id">{{ local(s.name_en, s.name_ar) }}</option>
          </select>
        </label>
        <label class="relative grid flex-1 gap-1" style="min-width: 12rem">
          <span class="text-xs text-ink-soft">{{ t('common.search') }}</span>
          <Search class="pointer-events-none absolute start-3 bottom-3 size-4 text-subtle" />
          <input
            v-model.lazy="filters.q"
            type="search"
            class="h-10 rounded-lg border border-line bg-surface ps-9 pe-3"
            :placeholder="t('purchasing.orders.search')"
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
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.warehouse') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.orders.order_date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.orders.expected_on') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.total') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('common.status') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="o in page?.data ?? []"
              :key="o.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              @click="router.push({ name: 'purchasing.order', params: { id: o.id } })"
            >
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ o.code }}</td>
              <td class="px-4 py-2.5">{{ local(o.supplier.name_en, o.supplier.name_ar) }}</td>
              <td class="px-4 py-2.5">{{ local(o.warehouse.name_en, o.warehouse.name_ar) }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(o.order_date) }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ o.expected_on ? format.date(o.expected_on) : '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(o.total) }}</td>
              <td class="px-4 py-2.5">
                <AppBadge :tone="orderTone[o.status]">{{ t(`purchasing.orders.status.${o.status}`) }}</AppBadge>
              </td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="7" class="px-4 py-10 text-center text-ink-soft">{{ t('purchasing.orders.empty') }}</td>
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
