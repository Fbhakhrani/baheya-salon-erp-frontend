<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { hrApi, leaveApi } from '../api'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatTile from '../components/StatTile.vue'
import type { EmployeeDocument, LeaveRequest } from '../types'
import { usePeople } from '../util'

const { t, name } = usePeople()
const format = useFormat()
const session = useSession()

const stats = ref<Awaited<ReturnType<typeof hrApi.dashboard>> | null>(null)
const documents = ref<EmployeeDocument[]>([])
const pending = ref<LeaveRequest[]>([])

onMounted(async () => {
  const [dashboard, expiring] = await Promise.all([hrApi.dashboard(), hrApi.expiring()])
  stats.value = dashboard
  documents.value = expiring
  if (session.can('leave.approve')) pending.value = (await leaveApi.requests({ status: 'pending' })).data
})
</script>

<template>
  <div>
    <PageHeader :title="t('hr.title')" :subtitle="t('hr.subtitle')" />
    <PeopleTabs />

    <div v-if="!stats" class="grid place-items-center py-20"><AppSpinner /></div>
    <template v-else>
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile :label="t('hr.headcount')" :value="stats.headcount" :hint="t('hr.on_probation', { n: stats.by_status.probation ?? 0 })" />
        <StatTile
          :label="t('hr.saudization')"
          :value="stats.saudization === null ? '—' : `${stats.saudization}%`"
          :hint="t('hr.saudis_of', { n: stats.saudis, total: stats.headcount })"
        />
        <StatTile
          :label="t('hr.documents_expiring')"
          :value="stats.documents_expiring"
          :tone="stats.documents_expiring ? 'warning' : undefined"
          :hint="stats.documents_expired ? t('hr.documents_expired_n', { n: stats.documents_expired }) : undefined"
        />
        <StatTile :label="t('hr.on_notice')" :value="stats.by_status.notice ?? 0" />
      </div>

      <div class="mt-5 grid gap-5 lg:grid-cols-2">
        <AppCard :title="t('hr.expiring_documents')" :padded="false">
          <p v-if="!documents.length" class="p-5 text-sm text-muted">{{ t('hr.nothing_expiring') }}</p>
          <ul v-else class="divide-y divide-line">
            <li v-for="doc in documents.slice(0, 8)" :key="doc.id" class="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <RouterLink :to="{ name: 'people.employee', params: { id: doc.employee_id }, query: { tab: 'documents' } }" class="min-w-0">
                <span class="block truncate font-medium text-ink">{{ name(doc.employee) }}</span>
                <span class="text-xs text-muted">{{ t(`hr.document_types.${doc.type}`) }} · {{ format.date(doc.expires_on) }}</span>
              </RouterLink>
              <span
                class="text-xs font-medium whitespace-nowrap"
                :class="(doc.days_left ?? 0) < 0 ? 'text-danger' : (doc.days_left ?? 0) <= 30 ? 'text-warning' : 'text-muted'"
              >
                {{
                  (doc.days_left ?? 0) < 0
                    ? t('hr.expired_days_ago', { n: -(doc.days_left ?? 0) })
                    : t('hr.days_left', { n: doc.days_left })
                }}
              </span>
            </li>
          </ul>
        </AppCard>

        <AppCard :title="t('hr.by_branch')">
          <ul class="space-y-3">
            <li v-for="row in stats.by_branch" :key="row.name_en" class="text-sm">
              <div class="flex justify-between">
                <span>{{ name(row) }}</span><span class="tabular-nums text-muted">{{ row.n }}</span>
              </div>
              <div class="mt-1 h-2 rounded-full bg-surface-muted">
                <div class="h-2 rounded-full bg-primary" :style="{ width: `${(row.n / Math.max(stats.headcount, 1)) * 100}%` }" />
              </div>
            </li>
          </ul>
          <div
            v-if="stats.probation_ending.length || stats.contracts_ending.length"
            class="mt-5 space-y-2 border-t border-line pt-4 text-sm"
          >
            <p v-for="row in stats.probation_ending" :key="`p${row.id}`">
              <RouterLink :to="{ name: 'people.employee', params: { id: row.id } }" class="font-medium text-ink hover:underline">{{
                name(row)
              }}</RouterLink>
              — {{ t('hr.probation_ends', { date: format.date(row.ends_on) }) }}
            </p>
            <p v-for="row in stats.contracts_ending" :key="`c${row.id}`">
              <RouterLink :to="{ name: 'people.employee', params: { id: row.id } }" class="font-medium text-ink hover:underline">{{
                name(row)
              }}</RouterLink>
              — {{ t('hr.contract_ends', { date: format.date(row.ends_on) }) }}
            </p>
          </div>
        </AppCard>

        <AppCard v-if="pending.length" :title="t('hr.leave_waiting')" :padded="false">
          <ul class="divide-y divide-line">
            <li v-for="request in pending.slice(0, 6)" :key="request.id" class="flex items-center justify-between px-5 py-3 text-sm">
              <span>
                <span class="block font-medium text-ink">{{ name(request.employee) }}</span>
                <span class="text-xs text-muted"
                  >{{ name(request.leave_type) }} · {{ format.date(request.starts_on) }} → {{ format.date(request.ends_on) }}</span
                >
              </span>
              <RouterLink :to="{ name: 'people.leave' }" class="text-xs font-medium text-primary">{{ t('hr.review') }}</RouterLink>
            </li>
          </ul>
        </AppCard>
      </div>
    </template>
  </div>
</template>
