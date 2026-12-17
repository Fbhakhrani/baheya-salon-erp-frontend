<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { dailyApi, type SummaryRow } from './api'

/** The morning summaries, newest day first: the company and each branch. */
const { t, locale } = useI18n()
const format = useFormat()
const rows = ref<SummaryRow[]>([])
const loading = ref(true)

onMounted(async () => {
  try {
    rows.value = await dailyApi.list()
  } finally {
    loading.value = false
  }
})

const days = computed(() => {
  const out: { date: string; rows: SummaryRow[] }[] = []
  for (const r of rows.value) {
    const last = out.at(-1)
    if (last?.date === r.date) last.rows.push(r)
    else out.push({ date: r.date, rows: [r] })
  }
  return out
})

const name = (r: SummaryRow) =>
  r.branch ? (locale.value === 'ar' && r.branch.name_ar ? r.branch.name_ar : r.branch.name_en) : t('daily.all_branches')
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <PageHeader :title="t('daily.title')" :subtitle="t('daily.subtitle')">
      <template #actions
        ><AppButton :to="{ name: 'reports' }">{{ t('daily.all_reports') }}</AppButton></template
      >
    </PageHeader>
    <p
      v-if="!loading && !days.length"
      class="rounded-(--radius-card) border border-line bg-surface px-4 py-10 text-center text-sm text-muted"
    >
      {{ t('daily.none') }}
    </p>
    <section v-for="d in days" :key="d.date" class="mb-4 overflow-hidden rounded-(--radius-card) border border-line bg-surface">
      <h2 class="border-b border-line bg-surface-muted/60 px-4 py-2 text-sm font-semibold">{{ format.date(d.date) }}</h2>
      <RouterLink
        v-for="r in d.rows"
        :key="r.id"
        :to="{ name: 'reports.daily.show', params: { id: r.id } }"
        class="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-surface-muted/50"
      >
        <span class="min-w-0 flex-1 text-sm" :class="r.branch ? '' : 'font-semibold'">{{ name(r) }}</span>
        <span class="text-xs text-muted">{{ t('daily.invoices_n', { n: r.invoices }) }}</span>
        <span class="w-32 text-end text-sm font-medium tabular-nums">{{ format.money(r.sales) }}</span>
        <ChevronRight class="size-4 text-subtle rtl:rotate-180" />
      </RouterLink>
    </section>
  </div>
</template>
