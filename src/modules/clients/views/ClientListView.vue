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
import type { Client } from '@/types/api'

const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()

const list = useListView<Client>({ endpoint: '/clients', searchBase: '/search/clients', sort: '-created_at', include: 'preferredBranch' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('clients.code'), sortable: true, class: 'w-32 whitespace-nowrap' },
  { key: 'first_name', label: t('clients.name'), sortable: true },
  { key: 'mobile', label: t('clients.mobile'), class: 'whitespace-nowrap' },
  { key: 'branch', label: t('clients.preferred_branch'), class: 'hidden md:table-cell' },
  { key: 'last_visit_at', label: t('clients.last_visit'), sortable: true, class: 'hidden lg:table-cell' },
  { key: 'is_active', label: t('common.status') },
])

const displayName = (client: Client) => (locale.value === 'ar' && client.full_name_ar) || client.full_name

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader
      :title="t('clients.title')"
      :subtitle="list.total.value !== null ? t('clients.count', { count: format.number(list.total.value) }) : undefined"
    >
      <template #actions>
        <AppButton v-if="session.can('clients.create')" variant="primary" :icon="Plus" :to="{ name: 'clients.create' }">{{
          t('clients.new')
        }}</AppButton>
      </template>
    </PageHeader>

    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('clients.title')" />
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
        @row-click="(row) => router.push({ name: 'clients.show', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-first_name="{ row }">
          <span class="font-medium text-ink">{{ displayName(row) }}</span>
        </template>
        <template #cell-mobile="{ row }"
          ><span dir="ltr" class="whitespace-nowrap">{{ format.phone(row.mobile) }}</span></template
        >
        <template #cell-branch="{ row }">{{
          row.preferred_branch ? (locale === 'ar' ? row.preferred_branch.name_ar : row.preferred_branch.name_en) : '—'
        }}</template>
        <template #cell-last_visit_at="{ row }">{{ format.date(row.last_visit_at) }}</template>
        <template #cell-is_active="{ row }">
          <AppBadge :tone="row.is_active ? 'success' : 'neutral'">{{ row.is_active ? t('common.active') : t('common.inactive') }}</AppBadge>
        </template>
      </ListTable>
    </AppCard>
  </div>
</template>
