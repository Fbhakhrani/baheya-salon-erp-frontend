<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import SearchPanel from '@/components/search/SearchPanel.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppCard from '@/components/ui/AppCard.vue'
import ListPager from '@/components/ui/ListPager.vue'
import ListTable, { type Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useListView } from '@/composables/useListView'
import AppointmentDialog from '@/modules/bookings/components/AppointmentDialog.vue'
import AppointmentPanel from '@/modules/bookings/components/AppointmentPanel.vue'
import BookingTabs from '@/modules/bookings/components/BookingTabs.vue'
import { statusTone } from '@/modules/bookings/status'
import { clock } from '@/modules/bookings/time'
import type { Appointment, VisitKind } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

/** Every booked appointment (Bookings), or every walk-in (Walk-ins), with the search panel. */
const props = withDefaults(defineProps<{ kind?: VisitKind }>(), { kind: 'booking' })
const { t, locale } = useI18n()
const format = useFormat()

const list = useListView<Appointment>({
  endpoint: '/appointments',
  searchBase: '/search/appointments',
  sort: '-starts_at',
  params: { kind: props.kind },
})
const selected = ref<Appointment | null>(null)
const editing = ref<Appointment | null>(null)
const dialogOpen = ref(false)

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('bookings.reference'), sortable: true, class: 'w-32 whitespace-nowrap' },
  { key: 'starts_at', label: t('bookings.when'), sortable: true, class: 'whitespace-nowrap' },
  { key: 'client', label: t('bookings.client') },
  { key: 'services', label: t('bookings.services'), class: 'hidden lg:table-cell' },
  { key: 'branch', label: t('bookings.branch'), class: 'hidden md:table-cell' },
  { key: 'status', label: t('common.status') },
  { key: 'total', label: t('bookings.total'), sortable: true, align: 'end' },
])

const local = useLocalName()
const zone = (a: Appointment) => a.branch?.timezone ?? 'Asia/Riyadh'
const serviceNames = (a: Appointment) => (a.lines ?? []).map((l) => local(l.service)).join(' · ')
const clientName = (a: Appointment) =>
  a.client ? (locale.value === 'ar' && a.client.full_name_ar) || a.client.full_name : a.guest_name || t('bookings.walk_in_guest')

function edit(a: Appointment): void {
  selected.value = null
  editing.value = a
  dialogOpen.value = true
}

onMounted(() => void list.init())
/** The calendar date a time falls on in the branch's time zone (YYYY-MM-DD). */
function calendarDate(at: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at))
}
</script>

<template>
  <div>
    <PageHeader :title="t(kind === 'walk_in' ? 'nav.walk_ins' : 'nav.bookings')" />
    <BookingTabs :kind="kind" />

    <AppCard :padded="false">
      <div class="flex flex-wrap items-start gap-3 border-b border-line p-4">
        <SearchPanel
          class="min-w-0 flex-1"
          :search="list.search"
          :favorite-name="t(kind === 'walk_in' ? 'walk_ins.all' : 'bookings.all')"
        />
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
        @row-click="(row) => (selected = row as Appointment)"
      >
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs">{{ row.code }}</span></template
        >
        <template #cell-starts_at="{ row }">
          <!-- A visit after midnight shows its own date, and the working day it belongs to. -->
          {{ format.date(calendarDate(row.starts_at, zone(row))) }}
          <span class="text-muted" dir="ltr">{{ clock(row.starts_at, zone(row)) }}</span>
          <span v-if="calendarDate(row.starts_at, zone(row)) !== row.date" class="block text-xs text-muted">
            {{ t('bookings.night_of', { date: format.date(row.date) }) }}
          </span>
        </template>
        <template #cell-client="{ row }">
          {{ clientName(row) }}
          <span v-if="row.queue_number" class="ms-1 text-xs text-muted">#{{ row.queue_number }}</span>
        </template>
        <template #cell-services="{ row }"
          ><span class="text-muted">{{ serviceNames(row) }}</span></template
        >
        <template #cell-branch="{ row }">{{ local(row.branch) }}</template>
        <template #cell-status="{ row }"
          ><AppBadge :tone="statusTone[row.status as Appointment['status']]">{{ t(`bookings.statuses.${row.status}`) }}</AppBadge></template
        >
        <template #cell-total="{ row }">{{ format.money(row.total) }}</template>
      </ListTable>
    </AppCard>

    <AppointmentPanel
      :appointment-id="selected?.id ?? null"
      :timezone="selected ? zone(selected) : 'Asia/Riyadh'"
      @close="selected = null"
      @changed="list.load"
      @edit="edit"
    />
    <AppointmentDialog
      v-if="editing"
      v-model:open="dialogOpen"
      :branch-id="editing.branch_id"
      :timezone="zone(editing)"
      :appointment="editing"
      @saved="list.load"
    />
  </div>
</template>
