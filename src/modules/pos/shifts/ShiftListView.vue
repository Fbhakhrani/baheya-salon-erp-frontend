<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { text, total } from '@/app/money'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { shiftsApi, type CashShift, type Page } from './api'

/** Cashier shifts: who held the till, when, and whether the cash counted matched. */
const { t, locale } = useI18n()
const router = useRouter()
const format = useFormat()

const page = ref(1)
const status = ref('')
const review = ref(String(useRoute().query.review ?? ''))
const reviewTone = { pending: 'warning', approved: 'success', flagged: 'danger' } as const
/** The difference over every way of paying, from the closing counts (the cash only for older shifts). */
const totalDifference = (s: CashShift): string | null =>
  s.counts ? text(total(Object.values(s.counts).map((c) => c.difference))) : s.difference
const result = ref<Page<CashShift> | null>(null)
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    result.value = await shiftsApi.list({
      page: page.value,
      status: status.value || undefined,
      review: review.value || undefined,
      sort: sort.value || undefined,
    })
  } finally {
    loading.value = false
  }
}
onMounted(load)
/** The order chosen by a column heading: newest opened first until one is. */
const sort = ref('')
watch([status, review, sort], () => {
  page.value = 1
  void load()
})
watch(page, load)

const local = (b: CashShift['branch']): string => (b ? (locale.value === 'ar' && b.name_ar) || b.name_en : '')
const tone = (d: string | null): 'success' | 'warning' | 'danger' =>
  Number(d ?? 0) === 0 ? 'success' : Number(d) < 0 ? 'danger' : 'warning'
</script>

<template>
  <div>
    <PageHeader :title="t('shifts.title')">
      <template #actions>
        <select v-model="status" class="h-10 rounded-lg border border-line bg-surface px-3 text-sm" :aria-label="t('shifts.status')">
          <option value="">{{ t('shifts.all') }}</option>
          <option value="open">{{ t('shifts.statuses.open') }}</option>
          <option value="closed">{{ t('shifts.statuses.closed') }}</option>
        </select>
        <select v-model="review" class="h-10 rounded-lg border border-line bg-surface px-3 text-sm" :aria-label="t('shifts.review')">
          <option value="">{{ t('shifts.reviews.all') }}</option>
          <option value="pending">{{ t('shifts.reviews.pending') }}</option>
          <option value="flagged">{{ t('shifts.reviews.flagged') }}</option>
          <option value="approved">{{ t('shifts.reviews.approved') }}</option>
        </select>
        <AppButton :to="{ name: 'pos' }">{{ t('nav.pos') }}</AppButton>
      </template>
    </PageHeader>
    <AppCard :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-start text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="code" :label="t('shifts.code')" /></th>
              <th class="px-4 py-3 text-start font-medium">{{ t('shifts.cashier') }}</th>
              <th class="hidden px-4 py-3 text-start font-medium md:table-cell">{{ t('bookings.branch') }}</th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="sort" by="opened_at" :label="t('shifts.opened_at')" />
              </th>
              <th class="hidden px-4 py-3 text-end font-medium lg:table-cell">
                <SortButton v-model:sort="sort" by="expected_cash" :label="t('shifts.expected_cash')" />
              </th>
              <th class="hidden px-4 py-3 text-end font-medium lg:table-cell">
                <SortButton v-model:sort="sort" by="counted_cash" :label="t('shifts.counted_cash')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">
                <SortButton v-model:sort="sort" by="difference" :label="t('shifts.difference')" />
              </th>
              <th class="hidden px-4 py-3 text-end font-medium sm:table-cell">
                <SortButton v-model:sort="sort" by="review_status" :label="t('shifts.review')" />
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="s in result?.data ?? []"
              :key="s.id"
              class="cursor-pointer hover:bg-surface-muted"
              @click="router.push({ name: 'shift', params: { id: s.id } })"
            >
              <td class="px-4 py-3 font-mono text-xs">{{ s.code }}</td>
              <td class="px-4 py-3">{{ s.cashier?.name }}</td>
              <td class="hidden px-4 py-3 md:table-cell">{{ local(s.branch) }}</td>
              <td class="px-4 py-3 whitespace-nowrap">{{ format.date(s.opened_at) }}</td>
              <td class="hidden px-4 py-3 text-end tabular-nums lg:table-cell">
                {{ s.expected_cash !== null ? format.money(s.expected_cash) : '—' }}
              </td>
              <td class="hidden px-4 py-3 text-end tabular-nums lg:table-cell">
                {{ s.counted_cash !== null ? format.money(s.counted_cash) : '—' }}
              </td>
              <td class="px-4 py-3 text-end">
                <AppBadge v-if="s.status === 'open'" tone="info">{{ t('shifts.statuses.open') }}</AppBadge>
                <AppBadge v-else :tone="tone(totalDifference(s))">{{ format.money(totalDifference(s) ?? 0) }}</AppBadge>
              </td>
              <td class="hidden px-4 py-3 text-end sm:table-cell">
                <AppBadge v-if="s.review_status" :tone="reviewTone[s.review_status]">{{ t(`shifts.reviews.${s.review_status}`) }}</AppBadge>
              </td>
            </tr>
            <tr v-if="!loading && !result?.data.length">
              <td colspan="8" class="px-4 py-10 text-center text-ink-soft">{{ t('shifts.empty') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="result && result.meta.last_page > 1" class="flex items-center justify-end gap-2 border-t border-line p-3 text-sm">
        <span class="text-ink-soft">{{ result.meta.current_page }} / {{ result.meta.last_page }}</span>
        <AppButton size="sm" :icon="ChevronLeft" :disabled="page <= 1" :aria-label="t('common.previous')" @click="page--" />
        <AppButton
          size="sm"
          :icon="ChevronRight"
          :disabled="page >= result.meta.last_page"
          :aria-label="t('common.next')"
          @click="page++"
        />
      </div>
    </AppCard>
  </div>
</template>
