<script setup lang="ts">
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
import { giftStatusTone } from '@/modules/pos/giftCards'
import type { GiftCard } from '@/types/api'

/** Gift cards sold, what is left on them and when they expire. */
const { t, locale } = useI18n()
const router = useRouter()
const format = useFormat()

const list = useListView<GiftCard>({ endpoint: '/gift-cards', searchBase: '/search/gift-cards', sort: '-created_at' })

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('gift.code'), sortable: true, class: 'w-40 whitespace-nowrap' },
  { key: 'type', label: t('gift.kind') },
  { key: 'person', label: t('gift.for_whom') },
  { key: 'left', label: t('gift.left_short'), align: 'end' },
  { key: 'expires_on', label: t('gift.expires_on'), sortable: true, class: 'hidden md:table-cell whitespace-nowrap' },
  { key: 'status', label: t('common.status') },
])

const left = (c: GiftCard) =>
  c.type === 'value' ? format.money(c.balance ?? 0) : t('gift.sessions_left', { n: (c.items ?? []).reduce((s, i) => s + i.remaining, 0) })
const person = (c: GiftCard) =>
  c.recipient_name ?? (c.client ? (locale.value === 'ar' && c.client.full_name_ar) || c.client.full_name : '—')

onMounted(() => void list.init())
</script>

<template>
  <div>
    <PageHeader :title="t('gift.title')">
      <template #actions>
        <AppButton :to="{ name: 'invoices' }">{{ t('pos.invoices') }}</AppButton>
        <AppButton variant="primary" :to="{ name: 'pos' }">{{ t('nav.pos') }}</AppButton>
      </template>
    </PageHeader>
    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel class="min-w-0 flex-1" :search="list.search" :favorite-name="t('gift.title')" />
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
        @row-click="(row) => router.push({ name: 'gift-card', params: { id: row.id } })"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs" dir="ltr">{{ row.code }}</span></template
        >
        <template #cell-type="{ row }">{{ t(`gift.types.${row.type}`) }}</template>
        <template #cell-person="{ row }">{{ person(row) }}</template>
        <template #cell-left="{ row }">{{ left(row) }}</template>
        <template #cell-expires_on="{ row }">{{ row.expires_on ? format.date(row.expires_on) : t('gift.never') }}</template>
        <template #cell-status="{ row }"
          ><AppBadge :tone="giftStatusTone[row.status as GiftCard['status']]">{{ t(`gift.statuses.${row.status}`) }}</AppBadge></template
        >
      </ListTable>
    </AppCard>
  </div>
</template>
