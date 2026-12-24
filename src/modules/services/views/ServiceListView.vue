<script setup lang="ts">
import { FolderTree, Plus, Armchair } from 'lucide-vue-next'
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import CommissionBadge from '@/components/commission/CommissionBadge.vue'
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
import type { Service } from '@/types/api'

const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()

const list = useListView<Service>({ endpoint: '/services', searchBase: '/search/services', sort: 'name_en' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('services.code'), sortable: true, class: 'w-28 whitespace-nowrap' },
  { key: 'name_en', label: t('services.name'), sortable: true },
  { key: 'category', label: t('services.category'), class: 'hidden md:table-cell' },
  { key: 'duration_minutes', label: t('services.duration'), sortable: true, class: 'whitespace-nowrap' },
  { key: 'price', label: t('services.price'), sortable: true, align: 'end', class: 'whitespace-nowrap' },
  { key: 'branches', label: t('services.branches'), class: 'hidden lg:table-cell' },
  { key: 'commission', label: t('commission.title'), class: 'hidden lg:table-cell' },
  { key: 'is_active', label: t('common.status') },
])

const name = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader
      :title="t('services.title')"
      :subtitle="list.total.value !== null ? t('services.count', { count: format.number(list.total.value) }, list.total.value) : undefined"
    >
      <template #actions>
        <AppButton :icon="FolderTree" :to="{ name: 'services.categories' }">{{ t('categories.title') }}</AppButton>
        <AppButton :icon="Armchair" :to="{ name: 'services.departments' }">{{ t('capacity.departments_title') }}</AppButton>
        <AppButton v-if="session.can('services.manage')" variant="primary" :icon="Plus" :to="{ name: 'services.create' }">{{
          t('services.new')
        }}</AppButton>
      </template>
    </PageHeader>

    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('services.title')" />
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
        @row-click="(row) => router.push({ name: 'services.edit', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-name_en="{ row }">
          <span class="flex items-center gap-2">
            <span v-if="row.color" class="size-2.5 shrink-0 rounded-full" :style="{ background: row.color }" />
            <span class="font-medium text-ink">{{ name(row) }}</span>
          </span>
        </template>
        <template #cell-category="{ row }">{{ row.category ? name(row.category) : '—' }}</template>
        <template #cell-duration_minutes="{ row }">{{ t('services.minutes', { count: row.duration_minutes }) }}</template>
        <template #cell-price="{ row }"
          ><span dir="ltr">{{ format.money(row.price) }}</span></template
        >
        <template #cell-branches="{ row }">{{
          t('services.branch_count', { count: row.branches_count ?? 0 }, row.branches_count ?? 0)
        }}</template>
        <template #cell-commission="{ row }"><CommissionBadge :rate="row.commission" /></template>
        <template #cell-is_active="{ row }">
          <AppBadge :tone="row.is_active ? 'success' : 'neutral'">{{ row.is_active ? t('common.active') : t('common.archived') }}</AppBadge>
        </template>
      </ListTable>
    </AppCard>
  </div>
</template>
