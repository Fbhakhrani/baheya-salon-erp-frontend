<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import SearchPanel from '@/components/search/SearchPanel.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import ListPager from '@/components/ui/ListPager.vue'
import ListTable, { type Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useListView } from '@/composables/useListView'
import { useSession } from '@/modules/auth/session'
import OffersTabs from '@/modules/offers/components/OffersTabs.vue'
import { dealSummary } from '@/modules/offers/summary'
import type { Deal } from '@/types/api'

/** Deals the POS applies by itself while they run. */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()
const list = useListView<Deal>({ endpoint: '/deals', searchBase: '/search/deals', sort: '-starts_on' })

const columns = computed<Column[]>(() => [
  { key: 'name_en', label: t('offers.deal'), sortable: true },
  { key: 'offer', label: t('offers.offer') },
  { key: 'starts_on', label: t('offers.when'), sortable: true, class: 'whitespace-nowrap' },
  { key: 'status', label: t('common.status') },
])
const tones = { running: 'success', scheduled: 'info', ended: 'neutral', paused: 'warning' } as const
const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader :title="t('nav.offers')">
      <template #actions>
        <AppButton v-if="session.can('offers.manage')" variant="primary" :icon="Plus" :to="{ name: 'offers.deals.create' }">{{
          t('offers.new_deal')
        }}</AppButton>
      </template>
    </PageHeader>
    <OffersTabs />
    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('offers.deals')" />
        <ListPager v-if="list.meta.value && !list.grouped.value" class="pt-1" :meta="list.meta.value" @change="list.setPage" />
      </div>
      <ListTable
        :rows="list.tableRows.value"
        :columns="columns"
        :loading="list.loading.value"
        :sort="list.state.sort"
        :group-pages="list.groupPages"
        @sort="list.setSort"
        @toggle-group="list.toggleGroup"
        @group-page="list.groupPage"
        @row-click="(row) => router.push({ name: 'offers.deals.edit', params: { id: row.id } })"
      >
        <template #cell-name_en="{ row }">{{ local(row) }}</template>
        <template #cell-offer="{ row }"
          ><span class="text-muted">{{ dealSummary(row, t, format.money) }}</span></template
        >
        <template #cell-starts_on="{ row }">
          {{ format.date(row.starts_on) }} – {{ row.ends_on ? format.date(row.ends_on) : t('offers.no_end') }}
          <span v-if="row.weekdays?.length" class="block text-xs text-muted">{{
            row.weekdays.map((d: string) => t(`hours.days.${d}`)).join(', ')
          }}</span>
        </template>
        <template #cell-status="{ row }"
          ><AppBadge :tone="tones[row.status as Deal['status']]">{{ t(`offers.deal_status.${row.status}`) }}</AppBadge></template
        >
      </ListTable>
    </AppCard>
  </div>
</template>
