<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { FilePlus2 } from 'lucide-vue-next'
import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { usePagedList } from '../usePagedList'

/** Freight, customs and clearing added to the cost of received goods. */
const { t } = useI18n()
const format = useFormat()
const session = useSession()
const router = useRouter()
const { local, inCurrency } = useBooks()

const filters = reactive({ sort: '' })
const { page, loading, changePage } = usePagedList(purchasingApi.landedCosts, filters)
</script>

<template>
  <div>
    <PageHeader :title="t('nav.purchasing')" :subtitle="t('purchasing.landed.intro')">
      <template v-if="session.can('purchasing.pay')" #actions>
        <AppButton variant="primary" :icon="FilePlus2" :to="{ name: 'purchasing.landed.create' }">{{
          t('purchasing.landed.new')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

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
                <SortButton v-model:sort="filters.sort" by="date" :label="t('purchasing.date')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.landed.receipt') }}</th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="description" :label="t('purchasing.landed.description')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="charged_by" :label="t('purchasing.landed.charged_by')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="filters.sort" by="before_vat" :label="t('purchasing.landed.before_vat')" />
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="c in page?.data ?? []"
              :key="c.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              @click="router.push({ name: 'purchasing.landed.show', params: { id: c.id } })"
            >
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ c.code }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(c.date) }}</td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ c.receipt.code }}</td>
              <td class="px-4 py-2.5">{{ c.description }}</td>
              <td class="px-4 py-2.5">{{ local(c.supplier.name_en, c.supplier.name_ar) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ inCurrency(c.amount, c.currency) }}</td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="6" class="px-4 py-10 text-center text-ink-soft">{{ t('purchasing.landed.empty') }}</td>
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
