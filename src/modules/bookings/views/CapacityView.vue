<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useLocalName } from '@/composables/useLocalName'
import { useSession } from '@/modules/auth/session'
import { bookingsApi } from '@/modules/bookings/api'
import BookingTabs from '@/modules/bookings/components/BookingTabs.vue'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import type { CapacityBoard } from '@/types/api'

/**
 * Seats of each department through a day at a branch: how many are booked and how many are
 * left at each time. Bookings only: walk-ins are never stopped and do not take a seat.
 * Refreshes on its own every minute.
 */
const { t } = useI18n()
const local = useLocalName()
const session = useSession()
const { branches, branchId, branch, load: loadBranches, choose } = useBookingBranch()

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: branch.value?.timezone ?? 'Asia/Riyadh' }).format(new Date())
const date = ref('')
const board = ref<CapacityBoard | null>(null)
const loading = ref(false)

async function load(): Promise<void> {
  if (!branchId.value || !date.value) return
  loading.value = true
  try {
    board.value = await bookingsApi.capacity(branchId.value, date.value)
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await loadBranches()
  date.value = today()
})
watch([branchId, date], () => void load())

const visibility = useDocumentVisibility()
useIntervalFn(() => {
  if (visibility.value === 'visible' && date.value === today()) void load()
}, 60_000)

function shift(days: number): void {
  const d = new Date(`${date.value}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  date.value = d.toISOString().slice(0, 10)
}

const isToday = computed(() => date.value === today())
const limited = computed(() => (board.value?.departments ?? []).filter((d) => d.seats !== null))
const unlimited = computed(() => (board.value?.departments ?? []).filter((d) => d.seats === null))

/** Cell colour by how full the department is. */
function tone(used: number, seats: number | null): string {
  if (seats === null || used === 0) return 'bg-surface text-subtle'
  if (used > seats) return 'bg-danger text-white'
  if (used === seats) return 'bg-danger-soft text-danger font-semibold'
  if (used / seats >= 0.75) return 'bg-warning-soft text-warning'
  return 'bg-success-soft text-success'
}
const left = (used: number, seats: number | null) => (seats === null ? null : Math.max(0, seats - used))
</script>

<template>
  <div>
    <PageHeader :title="t('nav.bookings')">
      <template #actions>
        <select
          v-if="branches.length > 1"
          :value="branchId"
          class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
          :aria-label="t('bookings.branch')"
          @change="choose(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b) }}</option>
        </select>
        <AppButton v-if="session.can('services.view')" :to="{ name: 'services.departments' }">{{ t('capacity.set_seats') }}</AppButton>
      </template>
    </PageHeader>
    <BookingTabs />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="grid size-10 place-items-center rounded-lg border border-line bg-surface hover:bg-canvas"
        :aria-label="t('bookings.previous_day')"
        @click="shift(-1)"
      >
        <ChevronLeft class="size-4 rtl:rotate-180" />
      </button>
      <input
        v-model="date"
        type="date"
        dir="ltr"
        class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
        :aria-label="t('bookings.date')"
      />
      <button
        type="button"
        class="grid size-10 place-items-center rounded-lg border border-line bg-surface hover:bg-canvas"
        :aria-label="t('bookings.next_day')"
        @click="shift(1)"
      >
        <ChevronRight class="size-4 rtl:rotate-180" />
      </button>
      <AppButton v-if="!isToday" @click="date = today()">{{ t('bookings.today') }}</AppButton>
      <AppSpinner v-if="loading" class="size-4 text-muted" />
      <p class="ms-auto text-xs text-muted">{{ t('capacity.board_hint') }}</p>
    </div>

    <div v-if="!board" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
    <template v-else>
      <!-- Now: one card per department -->
      <div v-if="isToday && limited.length" class="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AppCard v-for="d in limited" :key="d.id">
          <p class="text-sm font-medium">{{ local(d) }}</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums">
            {{ d.now }} <span class="text-base font-normal text-muted">/ {{ d.seats }}</span>
          </p>
          <p class="text-xs" :class="d.now >= (d.seats ?? 0) ? 'text-danger' : 'text-muted'">
            {{ d.now >= (d.seats ?? 0) ? t('capacity.full_now') : t('capacity.left_now', { n: left(d.now, d.seats) }) }}
          </p>
        </AppCard>
      </div>

      <AppCard :padded="false">
        <div v-if="board.departments.length === 0" class="px-4 py-10 text-center text-sm text-muted">
          {{ t('capacity.none_yet') }}
        </div>
        <div v-else class="overflow-x-auto">
          <table class="w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr class="text-muted">
                <th class="sticky start-0 z-10 min-w-44 border-b border-line bg-surface px-3 py-2 text-start font-semibold">
                  {{ t('capacity.department') }}
                </th>
                <th class="border-b border-line px-2 py-2 text-center font-semibold">{{ t('capacity.seats') }}</th>
                <th
                  v-for="(time, i) in board.times"
                  :key="time"
                  dir="ltr"
                  class="border-b border-line px-1 py-2 text-center font-semibold tabular-nums"
                  :class="isToday && board.now_index === i ? 'bg-primary-soft text-primary' : ''"
                >
                  {{ time }}
                </th>
                <th class="border-b border-line px-2 py-2 text-center font-semibold">{{ t('capacity.bookings') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="d in [...limited, ...unlimited]" :key="d.id">
                <td class="sticky start-0 z-10 border-b border-line bg-surface px-3 py-2 text-sm font-medium">{{ local(d) }}</td>
                <td class="border-b border-line px-2 py-2 text-center tabular-nums">{{ d.seats ?? t('capacity.no_limit') }}</td>
                <td
                  v-for="(used, i) in d.slots"
                  :key="i"
                  class="border-b border-s border-line px-1 py-2 text-center tabular-nums"
                  :class="tone(used, d.seats)"
                  :title="
                    d.seats === null
                      ? t('capacity.cell_unlimited', { used })
                      : t('capacity.cell', { used, seats: d.seats, left: left(used, d.seats) })
                  "
                >
                  {{ used || '' }}
                </td>
                <td class="border-b border-line px-2 py-2 text-center tabular-nums">{{ d.bookings }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex flex-wrap gap-3 border-t border-line p-3 text-xs text-muted">
          <span class="flex items-center gap-1.5"><span class="size-3 rounded bg-success-soft" />{{ t('capacity.legend_free') }}</span>
          <span class="flex items-center gap-1.5"><span class="size-3 rounded bg-warning-soft" />{{ t('capacity.legend_almost') }}</span>
          <span class="flex items-center gap-1.5"><span class="size-3 rounded bg-danger-soft" />{{ t('capacity.legend_full') }}</span>
          <span class="flex items-center gap-1.5"><span class="size-3 rounded bg-danger" />{{ t('capacity.legend_over') }}</span>
        </div>
      </AppCard>

      <AppCard v-if="board.overrides.length" class="mt-5" :padded="false">
        <h2 class="border-b border-line px-4 py-3 text-sm font-semibold">{{ t('capacity.overrides') }}</h2>
        <table class="w-full text-sm">
          <tbody>
            <tr v-for="o in board.overrides" :key="o.appointment_id + o.time" class="border-b border-line last:border-0">
              <td class="px-4 py-2 tabular-nums" dir="ltr">{{ o.time }}</td>
              <td class="px-4 py-2">{{ local(board.departments.find((d) => d.id === o.department_id)) }}</td>
              <td class="px-4 py-2 font-mono text-xs">{{ o.code }}</td>
              <td class="px-4 py-2 text-muted tabular-nums">{{ t('capacity.cell', { used: o.booked + 1, seats: o.seats, left: 0 }) }}</td>
              <td class="px-4 py-2">{{ o.reason }}</td>
              <td class="px-4 py-2 text-muted">{{ o.user }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </template>
  </div>
</template>
