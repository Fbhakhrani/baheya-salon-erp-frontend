<script setup lang="ts">
import { CalendarClock, KeyRound, Plus } from 'lucide-vue-next'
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
import type { StaffMember } from '@/types/api'

const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()

const list = useListView<StaffMember>({ endpoint: '/staff', searchBase: '/search/staff', sort: 'name_en' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('staff.code'), sortable: true, class: 'w-28 whitespace-nowrap' },
  { key: 'name_en', label: t('staff.name'), sortable: true },
  { key: 'home_branch', label: t('staff.home_branch'), class: 'hidden md:table-cell' },
  { key: 'mobile', label: t('staff.mobile'), class: 'hidden lg:table-cell' },
  { key: 'services_count', label: t('staff.skills') },
  { key: 'commission', label: t('commission.title'), class: 'hidden lg:table-cell' },
  { key: 'is_active', label: t('common.status') },
])

const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader
      :title="t('staff.title')"
      :subtitle="list.total.value !== null ? t('staff.count', { count: format.number(list.total.value) }, list.total.value) : undefined"
    >
      <template #actions>
        <AppButton :icon="CalendarClock" :to="{ name: 'staff.shifts' }">{{ t('staff_shifts.title') }}</AppButton>
        <AppButton v-if="session.can('staff.manage')" variant="primary" :icon="Plus" :to="{ name: 'staff.create' }">{{
          t('staff.new')
        }}</AppButton>
      </template>
    </PageHeader>

    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('staff.title')" />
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
        @row-click="(row) => router.push({ name: 'staff.edit', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-name_en="{ row }">
          <span class="flex items-center gap-2">
            <span class="size-2.5 shrink-0 rounded-full" :style="{ background: row.color ?? 'var(--color-line-strong)' }" />
            <span>
              <span class="flex items-center gap-1.5 font-medium text-ink">
                {{ local(row.name_en, row.name_ar) }}
                <KeyRound v-if="row.user_id" class="size-3.5 text-subtle" :aria-label="t('staff.can_sign_in')" />
              </span>
              <span class="block text-xs text-muted">{{ local(row.job_title_en, row.job_title_ar) }}</span>
            </span>
          </span>
        </template>
        <template #cell-home_branch="{ row }">{{ local(row.home_branch?.name_en, row.home_branch?.name_ar) || '—' }}</template>
        <template #cell-mobile="{ row }"
          ><span dir="ltr">{{ format.phone(row.mobile) }}</span></template
        >
        <template #cell-services_count="{ row }">{{
          t('staff.service_count', { count: row.services_count ?? 0 }, row.services_count ?? 0)
        }}</template>
        <template #cell-commission="{ row }">
          <CommissionBadge v-if="row.commission_override" :rate="row.commission_override" />
          <span v-else class="text-xs text-muted">{{ t('commission.per_service') }}</span>
        </template>
        <template #cell-is_active="{ row }">
          <AppBadge :tone="row.is_active ? 'success' : 'neutral'">{{ row.is_active ? t('common.active') : t('common.archived') }}</AppBadge>
        </template>
      </ListTable>
    </AppCard>
  </div>
</template>
