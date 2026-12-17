<script setup lang="ts">
import { PackagePlus, Plus } from 'lucide-vue-next'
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
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import { quantity } from '@/modules/inventory/format'
import type { Product } from '@/types/api'

const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()
const seesCosts = session.can('costing.view')

const list = useListView<Product>({ endpoint: '/products', searchBase: '/search/products', sort: 'name_en' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('inventory.code'), sortable: true, class: 'w-28 whitespace-nowrap' },
  { key: 'name_en', label: t('inventory.product'), sortable: true },
  { key: 'pack', label: t('inventory.bought_as'), class: 'hidden lg:table-cell' },
  { key: 'on_hand', label: t('inventory.on_hand'), align: 'end', class: 'whitespace-nowrap' },
  ...(seesCosts
    ? [
        { key: 'average_cost', label: t('inventory.average_cost'), align: 'end' as const, class: 'hidden md:table-cell whitespace-nowrap' },
        { key: 'stock_value', label: t('inventory.stock_value'), align: 'end' as const, class: 'hidden md:table-cell whitespace-nowrap' },
      ]
    : []),
  { key: 'use', label: t('inventory.use'), class: 'hidden xl:table-cell' },
])

const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader
      :title="t('nav.inventory')"
      :subtitle="
        list.total.value !== null ? t('inventory.product_count', { count: format.number(list.total.value) }, list.total.value) : undefined
      "
    >
      <template #actions>
        <AppButton
          v-if="session.can('inventory.stock')"
          :icon="PackagePlus"
          :to="{ name: 'inventory.operations.create', params: { type: 'receipt' } }"
          >{{ t('inventory.new_receipt') }}</AppButton
        >
        <AppButton v-if="session.can('inventory.manage')" variant="primary" :icon="Plus" :to="{ name: 'inventory.products.create' }">{{
          t('inventory.new_product')
        }}</AppButton>
      </template>
    </PageHeader>
    <InventoryTabs />

    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('inventory.products')" />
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
        @row-click="(row) => router.push({ name: 'inventory.products.edit', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-name_en="{ row }">
          <span class="font-medium text-ink">{{ local(row.name_en, row.name_ar) }}</span>
          <span class="block text-xs text-muted">{{ row.category ? local(row.category.name_en, row.category.name_ar) : '' }}</span>
        </template>
        <template #cell-pack="{ row }">{{
          row.purchase_unit_en ? local(row.purchase_unit_en, row.purchase_unit_ar) : t(`inventory.units.${row.unit}`)
        }}</template>
        <template #cell-on_hand="{ row }">
          <span class="inline-flex items-center gap-2" dir="ltr">
            <span :class="{ 'text-danger': Number(row.on_hand) < 0 }">{{ quantity(row.on_hand, row.unit, t) }}</span>
          </span>
          <AppBadge v-if="row.low_stock" tone="warning" class="ms-2">{{ t('inventory.low') }}</AppBadge>
        </template>
        <template #cell-average_cost="{ row }"
          ><span class="text-muted" dir="ltr"
            >{{ format.money(row.average_cost ?? 0) }} / {{ t(`inventory.units.${row.unit}`) }}</span
          ></template
        >
        <template #cell-stock_value="{ row }"
          ><span dir="ltr">{{ format.money(row.stock_value ?? 0) }}</span></template
        >
        <template #cell-use="{ row }">
          <span class="flex flex-wrap gap-1">
            <AppBadge v-if="row.kind === 'custody'" tone="info">{{ t('custody.kinds.custody') }}</AppBadge>
            <AppBadge v-if="row.used_in_services">{{ t('inventory.in_services') }}</AppBadge>
            <AppBadge v-if="row.sold_to_clients" tone="info">{{ t('inventory.retail') }}</AppBadge>
            <AppBadge v-if="!row.is_active" tone="neutral">{{ t('common.archived') }}</AppBadge>
          </span>
        </template>
      </ListTable>
    </AppCard>
  </div>
</template>
