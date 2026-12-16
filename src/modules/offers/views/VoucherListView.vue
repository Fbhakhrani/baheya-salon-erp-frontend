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
import { voucherSummary } from '@/modules/offers/summary'
import type { Voucher } from '@/types/api'

/** Discount vouchers given at the POS by their code. */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()
const list = useListView<Voucher>({ endpoint: '/vouchers', searchBase: '/search/vouchers', sort: '-created_at' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('offers.voucher_code'), sortable: true, class: 'whitespace-nowrap' },
  { key: 'name_en', label: t('offers.voucher'), sortable: true },
  { key: 'offer', label: t('offers.offer') },
  { key: 'starts_on', label: t('offers.when'), sortable: true, class: 'whitespace-nowrap' },
  { key: 'uses', label: t('offers.uses'), class: 'text-end whitespace-nowrap' },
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
        <AppButton v-if="session.can('offers.manage')" variant="primary" :icon="Plus" :to="{ name: 'offers.vouchers.create' }">{{
          t('offers.new_voucher')
        }}</AppButton>
      </template>
    </PageHeader>
    <OffersTabs />
    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('offers.vouchers')" />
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
        @row-click="(row) => router.push({ name: 'offers.vouchers.edit', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="rounded bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold tracking-wide" dir="ltr">{{
            row.code
          }}</span></template
        >
        <template #cell-name_en="{ row }">{{ local(row) }}</template>
        <template #cell-offer="{ row }"
          ><span class="text-muted">{{ voucherSummary(row, t, format.money) }}</span></template
        >
        <template #cell-starts_on="{ row }">
          {{ format.date(row.starts_on) }} – {{ row.ends_on ? format.date(row.ends_on) : t('offers.no_end') }}
        </template>
        <template #cell-uses="{ row }">
          <span dir="ltr">{{ row.uses }}{{ row.usage_limit ? ` / ${row.usage_limit}` : '' }}</span>
          <span v-if="Number(row.discount_given) > 0" class="block text-xs text-muted">−{{ format.money(row.discount_given ?? 0) }}</span>
        </template>
        <template #cell-status="{ row }"
          ><AppBadge :tone="tones[row.status as Voucher['status']]">{{ t(`offers.deal_status.${row.status}`) }}</AppBadge></template
        >
      </ListTable>
    </AppCard>
  </div>
</template>
