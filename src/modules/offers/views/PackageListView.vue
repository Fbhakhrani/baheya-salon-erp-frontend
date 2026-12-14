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
import type { Package } from '@/types/api'

/** Prepaid sessions, bundles and memberships on the menu. */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()
const list = useListView<Package>({ endpoint: '/packages', searchBase: '/search/packages', sort: 'name_en' })

const columns = computed<Column[]>(() => [
  { key: 'name_en', label: t('offers.package'), sortable: true },
  { key: 'kind', label: t('offers.kind') },
  { key: 'includes', label: t('offers.includes'), class: 'hidden lg:table-cell' },
  { key: 'validity_days', label: t('offers.validity'), class: 'hidden md:table-cell' },
  { key: 'price', label: t('offers.price'), sortable: true, align: 'end' },
  { key: 'is_active', label: t('common.status') },
])
const local = (item: { name_en: string | null; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en || ''
const includes = (p: Package) => (p.items ?? []).map((i) => `${local(i)} ×${i.quantity}`).join(' · ')

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader :title="t('nav.offers')">
      <template #actions>
        <AppButton v-if="session.can('offers.manage')" variant="primary" :icon="Plus" :to="{ name: 'offers.packages.create' }">{{
          t('offers.new_package')
        }}</AppButton>
      </template>
    </PageHeader>
    <OffersTabs />
    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('offers.packages')" />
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
        @row-click="(row) => router.push({ name: 'offers.packages.edit', params: { id: row.id } })"
      >
        <template #cell-name_en="{ row }">
          <span class="inline-flex items-center gap-2"
            ><span class="size-2.5 rounded-full" :style="{ background: row.color ?? 'var(--color-line-strong)' }" />{{ local(row) }}</span
          >
        </template>
        <template #cell-kind="{ row }">{{ t(`offers.kinds.${row.kind}`) }}</template>
        <template #cell-includes="{ row }">
          <span class="text-muted">
            {{ includes(row) }}
            <template v-if="row.discount_percent"> · −{{ Number(row.discount_percent) }}%</template>
          </span>
        </template>
        <template #cell-validity_days="{ row }">{{ row.validity_days ? t('offers.valid_days', { n: row.validity_days }) : '—' }}</template>
        <template #cell-price="{ row }">{{ format.money(row.price) }}</template>
        <template #cell-is_active="{ row }"
          ><AppBadge :tone="row.is_active ? 'success' : 'neutral'">{{
            row.is_active ? t('offers.on_sale') : t('offers.off_sale')
          }}</AppBadge></template
        >
      </ListTable>
    </AppCard>
  </div>
</template>
