<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useFormat } from '@/composables/useFormat'
import { dailyApi, type SummaryData, type SummaryRow } from './api'

/** One morning summary: the day's sales, payments, visits, tills and best sellers. */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const format = useFormat()

const summary = ref<(SummaryRow & { data: SummaryData }) | null>(null)
const sameDay = ref<SummaryRow[]>([])

watch(
  () => props.id,
  async (id) => {
    const res = await dailyApi.get(id)
    summary.value = res.data
    sameDay.value = res.same_day
  },
  { immediate: true },
)

const d = computed(() => summary.value?.data)
const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar ? ar : en)
const branchName = (r: SummaryRow) => (r.branch ? local(r.branch.name_en, r.branch.name_ar) : t('daily.all_branches'))

/** Sales against the same weekday last week. */
const change = computed(() => {
  if (!d.value) return null
  const before = Number(d.value.same_day_last_week.sales)
  if (!before) return null
  return Math.round(((Number(d.value.sales) - before) / before) * 100)
})
</script>

<template>
  <PageLoader v-if="!summary || !d" />
  <div v-else class="mx-auto max-w-6xl">
    <PageHeader :title="t('daily.day_title', { date: format.date(summary.date) })" :subtitle="branchName(summary)">
      <template #actions
        ><AppButton :to="{ name: 'reports.daily' }">{{ t('daily.title') }}</AppButton></template
      >
    </PageHeader>

    <nav v-if="sameDay.length > 1" class="mb-4 flex flex-wrap gap-1">
      <RouterLink
        v-for="r in sameDay"
        :key="r.id"
        :to="{ name: 'reports.daily.show', params: { id: r.id } }"
        class="rounded-full border px-3 py-1 text-sm"
        :class="r.id === summary.id ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-surface'"
        >{{ branchName(r) }}</RouterLink
      >
    </nav>

    <!-- Headline figures -->
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-(--radius-card) border border-line bg-surface p-4">
        <p class="text-xs text-muted">{{ t('daily.sales') }}</p>
        <p class="mt-1 text-2xl font-semibold tabular-nums">{{ format.money(d.sales) }}</p>
        <p v-if="change !== null" class="mt-1 text-xs" :class="change >= 0 ? 'text-success' : 'text-danger'">
          {{ change >= 0 ? '▲' : '▼' }} {{ Math.abs(change) }}% ·
          {{ t('daily.vs_last_week', { amount: format.money(d.same_day_last_week.sales) }) }}
        </p>
      </div>
      <div class="rounded-(--radius-card) border border-line bg-surface p-4">
        <p class="text-xs text-muted">{{ t('daily.invoices') }}</p>
        <p class="mt-1 text-2xl font-semibold tabular-nums">{{ d.invoices }}</p>
        <p class="mt-1 text-xs text-muted">{{ t('daily.average', { amount: format.money(d.average_ticket) }) }}</p>
      </div>
      <div class="rounded-(--radius-card) border border-line bg-surface p-4">
        <p class="text-xs text-muted">{{ t('daily.refunds') }}</p>
        <p class="mt-1 text-2xl font-semibold tabular-nums" :class="Number(d.refunds) ? 'text-danger' : ''">
          {{ format.money(d.refunds) }}
        </p>
        <p class="mt-1 text-xs text-muted">{{ t('daily.credit_notes_n', { n: d.refunds_count }) }}</p>
      </div>
      <div class="rounded-(--radius-card) border border-line bg-surface p-4">
        <p class="text-xs text-muted">{{ t('daily.discounts_vat') }}</p>
        <p class="mt-1 text-lg font-semibold tabular-nums">{{ format.money(d.discounts) }}</p>
        <p class="mt-1 text-xs text-muted">{{ t('daily.vat', { amount: format.money(d.vat) }) }}</p>
      </div>
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-3">
      <!-- Payments -->
      <section class="rounded-(--radius-card) border border-line bg-surface">
        <h2 class="border-b border-line px-4 py-2.5 text-sm font-semibold">{{ t('daily.payments') }}</h2>
        <p v-if="!d.payments.length" class="px-4 py-4 text-sm text-muted">—</p>
        <ul v-else class="divide-y divide-line text-sm">
          <li v-for="p in d.payments" :key="p.method" class="flex justify-between px-4 py-2">
            <span>{{ t(`pos.methods.${p.method}`) }}</span><span class="tabular-nums">{{ format.money(p.amount) }}</span>
          </li>
        </ul>
      </section>

      <!-- Visits -->
      <section class="rounded-(--radius-card) border border-line bg-surface">
        <h2 class="border-b border-line px-4 py-2.5 text-sm font-semibold">{{ t('daily.visits') }}</h2>
        <ul class="divide-y divide-line text-sm">
          <li
            v-for="k in ['booked', 'walk_ins', 'completed', 'no_shows', 'cancelled'] as const"
            :key="k"
            class="flex justify-between px-4 py-2"
          >
            <span>{{ t(`daily.visit.${k}`) }}</span><span
              class="tabular-nums"
              :class="k === 'no_shows' && d.visits[k] ? 'text-danger' : ''"
              >{{ d.visits[k] }}</span
            >
          </li>
          <li class="flex justify-between px-4 py-2">
            <span>{{ t('daily.new_clients') }}</span><span class="tabular-nums">{{ d.new_clients }}</span>
          </li>
        </ul>
      </section>

      <!-- Tills -->
      <section class="rounded-(--radius-card) border border-line bg-surface">
        <h2 class="border-b border-line px-4 py-2.5 text-sm font-semibold">{{ t('daily.tills') }}</h2>
        <ul class="divide-y divide-line text-sm">
          <li class="flex justify-between px-4 py-2">
            <span>{{ t('daily.till.closed') }}</span><span class="tabular-nums">{{ d.tills.closed }}</span>
          </li>
          <li class="flex justify-between px-4 py-2">
            <span>{{ t('daily.till.difference') }}</span><span
              class="tabular-nums"
              :class="Number(d.tills.difference) < 0 ? 'text-danger' : Number(d.tills.difference) > 0 ? 'text-warning' : ''"
              >{{ format.money(d.tills.difference) }}</span
            >
          </li>
          <li class="flex justify-between px-4 py-2">
            <span>{{ t('daily.till.to_review') }}</span><span class="tabular-nums">{{ d.tills.to_review }}</span>
          </li>
          <li class="flex justify-between px-4 py-2">
            <span>{{ t('daily.till.still_open') }}</span><span class="tabular-nums">{{ d.tills.still_open }}</span>
          </li>
        </ul>
      </section>
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-3">
      <section
        v-for="block in ['top_services', 'top_products', 'staff'] as const"
        :key="block"
        class="rounded-(--radius-card) border border-line bg-surface"
      >
        <h2 class="border-b border-line px-4 py-2.5 text-sm font-semibold">{{ t(`daily.${block}`) }}</h2>
        <p v-if="!d[block].length" class="px-4 py-4 text-sm text-muted">—</p>
        <ol v-else class="divide-y divide-line text-sm">
          <li v-for="(row, i) in d[block]" :key="i" class="flex items-center gap-2 px-4 py-2">
            <span class="w-4 text-xs text-subtle">{{ i + 1 }}</span>
            <span class="min-w-0 flex-1 truncate">{{ local(row.name_en, row.name_ar) }}</span>
            <span class="text-xs text-muted">×{{ 'services' in row ? row.services : Number(row.quantity) }}</span>
            <span class="w-24 text-end tabular-nums">{{ format.money(row.total) }}</span>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>
