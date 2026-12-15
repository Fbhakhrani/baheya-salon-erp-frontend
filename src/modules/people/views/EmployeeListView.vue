<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import SearchPanel from '@/components/search/SearchPanel.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import ListPager from '@/components/ui/ListPager.vue'
import ListTable, { type Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useListView } from '@/composables/useListView'
import { useSession } from '@/modules/auth/session'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Employee } from '../types'
import { usePeople } from '../util'

const { t, name, country } = usePeople()
const router = useRouter()
const session = useSession()
const format = useFormat()

const list = useListView<Employee>({ endpoint: '/hr/employees', searchBase: '/search/employees', sort: 'name_en' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('hr.employee_no'), sortable: true, class: 'w-28 whitespace-nowrap' },
  { key: 'name_en', label: t('hr.name'), sortable: true },
  { key: 'branch', label: t('hr.branch'), class: 'hidden md:table-cell' },
  { key: 'nationality', label: t('hr.nationality'), class: 'hidden lg:table-cell' },
  { key: 'hired_on', label: t('hr.hired_on'), sortable: true, class: 'hidden lg:table-cell' },
  { key: 'status', label: t('common.status') },
])

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader
      :title="t('hr.title')"
      :subtitle="
        list.total.value !== null ? t('hr.employee_count', { count: format.number(list.total.value) }, list.total.value) : undefined
      "
    >
      <template #actions>
        <AppButton v-if="session.can('hr.manage')" variant="primary" :icon="Plus" :to="{ name: 'people.employees.create' }">{{
          t('hr.new_employee')
        }}</AppButton>
      </template>
    </PageHeader>
    <PeopleTabs />

    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('hr.tabs.employees')" />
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
        @row-click="(row) => router.push({ name: 'people.employee', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-name_en="{ row }">
          <span class="block font-medium text-ink">{{ name(row) }}</span>
          <span class="block text-xs text-muted">{{ name(row.position) || '—' }}</span>
        </template>
        <template #cell-branch="{ row }">{{ name(row.branch) || '—' }}</template>
        <template #cell-nationality="{ row }">{{ country(row.nationality) }}</template>
        <template #cell-hired_on="{ row }">{{ format.date(row.hired_on) }}</template>
        <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      </ListTable>
    </AppCard>
  </div>
</template>
