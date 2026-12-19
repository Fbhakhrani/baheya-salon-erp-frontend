<script setup lang="ts">
import { ArrowLeftRight, ClipboardCheck, PackagePlus } from 'lucide-vue-next'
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
import type { StockDocument } from '@/types/api'

const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()

const list = useListView<StockDocument>({ endpoint: '/stock-documents', searchBase: '/search/stock-documents', sort: '-created_at' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('inventory.reference'), sortable: true, class: 'w-32 whitespace-nowrap' },
  { key: 'type', label: t('inventory.operation') },
  { key: 'document_date', label: t('inventory.date'), sortable: true, class: 'whitespace-nowrap' },
  { key: 'warehouse', label: t('inventory.warehouse') },
  { key: 'supplier', label: t('inventory.supplier_or_note'), class: 'hidden lg:table-cell' },
  { key: 'lines_count', label: t('inventory.products'), align: 'end' },
  { key: 'user', label: t('inventory.by'), class: 'hidden md:table-cell' },
])

const tones = { receipt: 'success', adjustment: 'warning', transfer: 'info', return: 'danger' } as const
const local = (w?: { name_en: string; name_ar: string | null } | null) => (w ? (locale.value === 'ar' && w.name_ar) || w.name_en : '')

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader :title="t('nav.inventory')">
      <template #actions>
        <template v-if="session.can('inventory.stock')">
          <AppButton :icon="ClipboardCheck" :to="{ name: 'inventory.operations.create', params: { type: 'adjustment' } }">{{
            t('inventory.new_count')
          }}</AppButton>
          <AppButton :icon="ArrowLeftRight" :to="{ name: 'inventory.operations.create', params: { type: 'transfer' } }">{{
            t('inventory.new_transfer')
          }}</AppButton>
          <AppButton
            variant="primary"
            :icon="PackagePlus"
            :to="
              session.can('purchasing.order')
                ? { name: 'purchasing.receive' }
                : { name: 'inventory.operations.create', params: { type: 'receipt' } }
            "
            >{{ t('inventory.new_receipt') }}</AppButton
          >
        </template>
      </template>
    </PageHeader>
    <InventoryTabs />

    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('inventory.operations')" />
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
        @row-click="(row) => router.push({ name: 'inventory.operations.show', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs">{{ row.code }}</span></template
        >
        <template #cell-type="{ row }"
          ><AppBadge :tone="tones[row.type]">{{ t(`inventory.types.${row.type}`) }}</AppBadge></template
        >
        <template #cell-document_date="{ row }">{{ format.date(row.document_date) }}</template>
        <template #cell-warehouse="{ row }">
          {{ local(row.warehouse) }}
          <template v-if="row.to_warehouse"><span class="text-subtle"> → </span>{{ local(row.to_warehouse) }}</template>
        </template>
        <template #cell-supplier="{ row }"
          ><span class="text-muted">{{ row.supplier ?? row.notes ?? '' }}</span></template
        >
        <template #cell-user="{ row }"
          ><span class="text-muted">{{ row.user ?? '' }}</span></template
        >
      </ListTable>
    </AppCard>
  </div>
</template>
