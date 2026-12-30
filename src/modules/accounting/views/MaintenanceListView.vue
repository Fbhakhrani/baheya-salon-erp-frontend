<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import { CalendarClock, Plus, Search } from 'lucide-vue-next'
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { accountingApi, type MaintenanceList } from '../api'
import CategoryServiceDialog from '../components/maintenance/CategoryServiceDialog.vue'
import ReportProblemDialog from '../components/maintenance/ReportProblemDialog.vue'
import { maintenanceTone } from '../components/maintenance/maintenance'
import { useBooks } from '../shared'

/** Maintenance of assets: problems reported, jobs being done, and the history. */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const { local, amount } = useBooks()

type Filter = 'open' | 'completed' | 'closed' | 'all'
const filters: Filter[] = ['open', 'completed', 'closed', 'all']
const filter = ref<Filter>(filters.find((f) => f === route.query.status) ?? 'open')
const search = ref('')
const list = ref<MaintenanceList | null>(null)
const loading = ref(false)
const reporting = ref(false)
const planning = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    list.value = await accountingApi.maintenanceJobs({ status: filter.value, q: search.value.trim() || undefined })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(filter, (value) => {
  void router.replace({ query: { ...route.query, status: value } })
  void load()
})
watch(search, useDebounceFn(load, 300))

const count = (f: Filter) => {
  const c = list.value?.counts ?? {}
  if (f === 'open') return (c.reported ?? 0) + (c.approved ?? 0)
  if (f === 'completed') return c.completed ?? 0
  if (f === 'closed') return (c.rejected ?? 0) + (c.cancelled ?? 0)
  return null
}
const show = (id: string) => router.push({ name: 'maintenance.show', params: { id } })
</script>

<template>
  <div>
    <PageHeader :title="t('nav.maintenance')" :subtitle="t('maintenance.subtitle')">
      <template #actions>
        <AppButton v-if="list?.can_plan" :icon="CalendarClock" @click="planning = true">{{
          t('maintenance.plans.for_category')
        }}</AppButton>
        <AppButton v-if="list?.can_report" variant="primary" :icon="Plus" @click="reporting = true">{{
          t('maintenance.report')
        }}</AppButton>
      </template>
    </PageHeader>

    <nav class="mb-5 flex gap-1 border-b border-line text-sm">
      <button
        v-for="item in filters"
        :key="item"
        type="button"
        class="-mb-px border-b-2 px-3 py-2"
        :class="filter === item ? 'border-primary font-medium text-ink' : 'border-transparent text-muted hover:text-ink'"
        @click="filter = item"
      >
        {{ t(`maintenance.filter.${item}`) }}
        <span v-if="count(item)" class="ms-1 rounded-full bg-surface-muted px-1.5 text-xs">{{ count(item) }}</span>
      </button>
    </nav>

    <AppCard :padded="false">
      <div class="px-5 pt-4">
        <AppInput v-model="search" class="max-w-sm" :placeholder="t('maintenance.search')" :icon="Search" />
      </div>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('maintenance.job') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('assets.asset') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('maintenance.problem') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('maintenance.who') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('maintenance.cost') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.state') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="job in list?.data ?? []"
              :key="job.id"
              class="cursor-pointer border-b border-line hover:bg-surface-muted"
              @click="show(job.id)"
            >
              <td class="px-4 py-2.5">
                <span class="font-mono text-xs">{{ job.code }}</span>
                <span class="block text-xs text-muted">{{ format.date(job.reported_on) }}</span>
              </td>
              <td class="px-4 py-2.5">
                <span class="font-mono text-xs text-muted">{{ job.asset.code }}</span>
                <span class="block font-medium">{{ local(job.asset.name_en, job.asset.name_ar) }}</span>
                <span class="block text-xs text-muted">{{
                  job.asset.branch ? local(job.asset.branch.name_en, job.asset.branch.name_ar) : ''
                }}</span>
              </td>
              <td class="max-w-xs px-4 py-2.5">
                <span class="line-clamp-2">{{ job.problem }}</span>
                <span class="mt-1 flex gap-1">
                  <AppBadge v-if="job.kind === 'service'" tone="info">{{ t('maintenance.kind.service') }}</AppBadge>
                  <AppBadge v-if="job.urgency === 'urgent'" tone="danger">{{ t('maintenance.urgency.urgent') }}</AppBadge>
                </span>
              </td>
              <td class="px-4 py-2.5 text-xs">
                <span class="block">{{ job.supplier ? local(job.supplier.name_en, job.supplier.name_ar) : (job.technician ?? '') }}</span>
                <span v-if="job.expected_on && job.status === 'approved'" class="block text-muted">{{
                  t('maintenance.expected', { date: format.date(job.expected_on) })
                }}</span>
              </td>
              <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ Number(job.cost) ? amount(job.cost) : '' }}</td>
              <td class="px-4 py-2.5">
                <AppBadge :tone="maintenanceTone[job.status]">{{ t(`maintenance.status.${job.status}`) }}</AppBadge>
              </td>
            </tr>
            <tr v-if="list && !list.data.length">
              <td colspan="6" class="px-4 py-10 text-center text-ink-soft">{{ loading ? '' : t('maintenance.empty') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <ReportProblemDialog v-model:open="reporting" @reported="show" />
    <CategoryServiceDialog v-if="list?.can_plan" v-model:open="planning" :categories="list.categories" />
  </div>
</template>
