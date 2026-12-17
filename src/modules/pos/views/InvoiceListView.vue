<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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
import { clock } from '@/modules/bookings/time'
import { refundsApi } from '@/modules/pos/refundsApi'
import type { Invoice } from '@/types/api'

/** Invoices and credit notes, with the search panel. */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()

const list = useListView<Invoice>({ endpoint: '/invoices', searchBase: '/search/invoices', sort: '-issued_at' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('pos.invoice_no'), sortable: true, class: 'w-36 whitespace-nowrap' },
  { key: 'issued_at', label: t('pos.date'), sortable: true, class: 'whitespace-nowrap' },
  { key: 'client', label: t('pos.client') },
  { key: 'branch', label: t('bookings.branch'), class: 'hidden md:table-cell' },
  { key: 'lines_count', label: t('pos.items'), align: 'end', class: 'hidden lg:table-cell' },
  { key: 'total', label: t('pos.total'), sortable: true, align: 'end' },
])

const local = (item?: { name_en: string; name_ar: string | null } | null) =>
  item ? (locale.value === 'ar' && item.name_ar) || item.name_en : ''
const clientName = (i: Invoice) =>
  i.client ? (locale.value === 'ar' && i.client.full_name_ar) || i.client.full_name : (i.guest_name ?? '—')

// Refund requests waiting: for managers to approve, for cashiers to pay back.
const waiting = ref(0)
onMounted(async () => {
  void list.init()
  if (session.can('sales.refund') || session.can('sales.refund_request')) {
    const r = await refundsApi.list({ status: 'open' })
    waiting.value = session.can('sales.refund') ? r.counts.pending : r.counts.approved
  }
})
</script>

<template>
  <div>
    <PageHeader :title="t('pos.invoices')">
      <template #actions>
        <AppButton v-if="session.can('sales.refund') || session.can('sales.refund_request')" :to="{ name: 'refund-requests' }">
          {{ t('refunds.title') }}
          <span v-if="waiting" class="ms-1.5 rounded-full bg-warning px-1.5 text-xs leading-5 font-semibold text-white">{{ waiting }}</span>
        </AppButton>
        <AppButton v-if="session.can('sales.sell')" :to="{ name: 'pos', query: { unfinished: '1' } }">{{
          t('pos.drafts.title')
        }}</AppButton>
        <AppButton v-if="session.can('sales.sell')" variant="primary" :to="{ name: 'pos' }">{{ t('nav.pos') }}</AppButton>
      </template>
    </PageHeader>
    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('pos.invoices')" />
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
        @row-click="(row) => router.push({ name: 'invoice', params: { id: row.id } })"
      >
        <template #cell-code="{ row }">
          <span class="font-mono text-xs">{{ row.code }}</span>
          <AppBadge v-if="row.type === 'credit_note'" tone="danger" class="ms-1">{{ t('pos.credit_note') }}</AppBadge>
          <AppBadge v-else-if="row.refunded_at" tone="warning" class="ms-1">{{ t('pos.refunded') }}</AppBadge>
        </template>
        <template #cell-issued_at="{ row }">
          {{ format.date(row.issued_at) }}
          <span class="text-muted" dir="ltr">{{ clock(row.issued_at, row.branch?.timezone ?? 'Asia/Riyadh') }}</span>
        </template>
        <template #cell-client="{ row }">{{ clientName(row) }}</template>
        <template #cell-branch="{ row }">{{ local(row.branch) }}</template>
        <template #cell-total="{ row }"
          ><span :class="Number(row.total) < 0 ? 'text-danger' : ''">{{ format.money(row.total) }}</span></template
        >
      </ListTable>
    </AppCard>
  </div>
</template>
