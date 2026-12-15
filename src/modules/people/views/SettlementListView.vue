<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { http } from '@/app/http'
import AppCard from '@/components/ui/AppCard.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import DataTable from '../components/DataTable.vue'
import ExitInsights from '../components/ExitInsights.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Settlement } from '../types'
import { usePeople } from '../util'

const { t, name } = usePeople()
const router = useRouter()
const format = useFormat()
const rows = ref<(Settlement & { id: string })[]>([])
const loading = ref(true)

const columns = computed<Column[]>(() => [
  { key: 'employee', label: t('hr.employee') },
  { key: 'reason', label: t('hr.eos.reason'), class: 'hidden md:table-cell' },
  { key: 'last_day', label: t('hr.eos.last_day') },
  { key: 'net', label: t('hr.eos.net'), align: 'end' },
  { key: 'status', label: t('common.status') },
])

onMounted(async () => {
  rows.value = (await http.get<{ data: (Settlement & { id: string })[] }>('/hr/separations', { params: { per_page: 100 } })).data.data
  loading.value = false
})
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.settlements')" :subtitle="t('hr.settlements_hint')" />
    <PeopleTabs />
    <ExitInsights class="mb-5" />
    <AppCard :padded="false">
      <DataTable
        :rows="rows"
        :columns="columns"
        :loading="loading"
        :empty-text="t('hr.no_settlements')"
        clickable
        @row-click="(row) => router.push({ name: 'people.settlement', params: { id: row.id } })"
      >
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-reason="{ row }">{{ t(`hr.reasons.${row.reason}`) }}</template>
        <template #cell-last_day="{ row }">{{ format.date(row.last_day) }}</template>
        <template #cell-net="{ row }"
          ><span class="tabular-nums">{{ format.money(row.net) }}</span></template
        >
        <template #cell-status="{ row }"><StatusBadge :status="row.status ?? 'draft'" /></template>
      </DataTable>
    </AppCard>
  </div>
</template>
