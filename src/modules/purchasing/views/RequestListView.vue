<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { FilePlus2 } from 'lucide-vue-next'
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi } from '../api'
import FilterPills from '../components/FilterPills.vue'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { requestTone } from '../shared'
import { usePagedList } from '../usePagedList'

/** Requests to pay suppliers: waiting for approval, approved and waiting to be paid, and done. */
const { t } = useI18n()
const format = useFormat()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { local, amount } = useBooks()

const filters = reactive({ status: String(route.query.status ?? ''), sort: '' })
const { page, loading, changePage } = usePagedList(purchasingApi.requests, filters)
const statuses = computed(() => [
  { value: '', label: t('common.all') },
  ...(['pending', 'approved', 'paid', 'rejected', 'cancelled'] as const).map((s) => ({
    value: s,
    label: t(`purchasing.requests.status.${s}`),
  })),
])
</script>

<template>
  <div>
    <PageHeader :title="t('nav.purchasing')">
      <template v-if="session.can('purchasing.request')" #actions>
        <AppButton variant="primary" :icon="FilePlus2" :to="{ name: 'purchasing.request.create' }">{{
          t('purchasing.requests.new')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <AppCard class="mb-4">
      <FilterPills v-model="filters.status" :options="statuses" />
    </AppCard>

    <AppCard :padded="false">
      <div class="flex items-center justify-end border-b border-line px-4 py-2">
        <ListPager v-if="page && page.total" :meta="page" @change="changePage" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="code" :label="t('purchasing.code')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="supplier" :label="t('purchasing.supplier')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="requested_by" :label="t('purchasing.requests.requested_by')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="needed_by" :label="t('purchasing.requests.needed_by')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="amount" :label="t('purchasing.amount')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="status" :label="t('common.status')" />
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="r in page?.data ?? []"
              :key="r.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              @click="router.push({ name: 'purchasing.request', params: { id: r.id } })"
            >
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ r.code }}</td>
              <td class="px-4 py-2.5">{{ local(r.supplier.name_en, r.supplier.name_ar) }}</td>
              <td class="px-4 py-2.5">
                {{ r.requester?.name ?? '—' }}
                <span class="block text-xs text-muted">{{ format.date(r.created_at) }}</span>
              </td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ r.needed_by ? format.date(r.needed_by) : '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(r.amount) }}</td>
              <td class="px-4 py-2.5">
                <AppBadge :tone="requestTone[r.status]">{{ t(`purchasing.requests.status.${r.status}`) }}</AppBadge>
              </td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="6" class="px-4 py-10 text-center text-ink-soft">{{ t('purchasing.requests.empty') }}</td>
            </tr>
            <tr v-if="loading && !page?.data.length">
              <td colspan="6" class="py-10 text-center"><AppSpinner /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </div>
</template>
