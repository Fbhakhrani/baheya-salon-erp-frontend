<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppCard from '@/components/ui/AppCard.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { lifecycleApi } from '../api'
import DataTable from '../components/DataTable.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import type { Checklist } from '../types'
import { today, usePeople } from '../util'

const { t, name } = usePeople()
const router = useRouter()
const format = useFormat()
const kind = ref<'onboarding' | 'offboarding'>('onboarding')
const status = ref<'open' | 'done'>('open')
const rows = ref<Checklist[]>([])
const loading = ref(true)

const columns = computed<Column[]>(() => [
  { key: 'employee', label: t('hr.employee') },
  { key: 'progress', label: t('hr.checklist.progress_label') },
  { key: 'next_due', label: t('hr.checklist.next_due') },
  { key: 'created_at', label: t('hr.checklist.started'), class: 'hidden md:table-cell' },
])

async function load(): Promise<void> {
  loading.value = true
  rows.value = await lifecycleApi.checklists({ kind: kind.value, status: status.value })
  loading.value = false
}
onMounted(load)
watch([kind, status], load)
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.onboarding')" :subtitle="t('hr.checklist.hint')" />
    <PeopleTabs />
    <div class="mb-5 flex flex-wrap gap-2">
      <button
        v-for="k in ['onboarding', 'offboarding'] as const"
        :key="k"
        type="button"
        class="rounded-full px-4 py-1.5 text-sm"
        :class="kind === k ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-surface-muted'"
        @click="kind = k"
      >
        {{ t(`hr.checklist.kinds.${k}`) }}
      </button>
      <span class="mx-2 border-s border-line" />
      <button
        v-for="s in ['open', 'done'] as const"
        :key="s"
        type="button"
        class="rounded-full px-4 py-1.5 text-sm"
        :class="status === s ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-surface-muted'"
        @click="status = s"
      >
        {{ t(`hr.checklist.statuses.${s}`) }}
      </button>
    </div>
    <AppCard :padded="false">
      <DataTable
        :rows="rows"
        :columns="columns"
        :loading="loading"
        :empty-text="t('hr.checklist.none')"
        clickable
        @row-click="(row) => router.push({ name: 'people.employee', params: { id: row.employee_id }, query: { tab: 'checklists' } })"
      >
        <template #cell-employee="{ row }">
          <span class="block font-medium text-ink">{{ name(row.employee) }}</span>
          <span class="text-xs text-muted"
            >{{ row.employee?.code }} · {{ t('hr.hired_on') }} {{ format.date(row.employee?.hired_on) }}</span
          >
        </template>
        <template #cell-progress="{ row }">
          <span class="flex items-center gap-2">
            <span class="h-1.5 w-24 rounded-full bg-surface-muted">
              <span
                class="block h-1.5 rounded-full bg-success"
                :style="{ width: `${row.items_count ? ((row.done_count ?? 0) / row.items_count) * 100 : 0}%` }"
              />
            </span>
            <span class="text-xs text-muted tabular-nums">{{ row.done_count }}/{{ row.items_count }}</span>
          </span>
        </template>
        <template #cell-next_due="{ row }">
          <span :class="row.next_due && row.next_due < today() ? 'font-medium text-danger' : ''">{{
            row.next_due ? format.date(row.next_due) : '—'
          }}</span>
        </template>
        <template #cell-created_at="{ row }">{{ format.date(row.created_at) }}</template>
      </DataTable>
    </AppCard>
  </div>
</template>
