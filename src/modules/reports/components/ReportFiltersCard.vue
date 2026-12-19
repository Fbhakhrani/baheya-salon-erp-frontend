<script setup lang="ts">
import { ChevronDown, SlidersHorizontal, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import RecordPicker from '@/components/search/RecordPicker.vue'
import { useLocalName } from '@/composables/useLocalName'
import { presets } from '../period'
import type { ReportFiltersState } from '../useReportFilters'

/** The period, branch, grouping and the other filters of the reports. */
const props = defineProps<{
  state: ReportFiltersState
  /** The sales report can be grouped by day, week, month, branch or cashier. */
  groupable: boolean
  branches: { id: string; name_en: string; name_ar: string | null }[]
}>()

const { t } = useI18n()
const local = useLocalName()
const {
  preset,
  setDate,
  picked,
  kinds,
  methods,
  filters,
  shows,
  kindLookup,
  methodLookup,
  lookup,
  showFilters,
  activeCount,
  clearFilters,
} = props.state
</script>

<template>
  <AppCard class="mb-4">
    <div class="flex flex-wrap items-end gap-3 text-sm">
      <label class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.period.label') }}</span>
        <select v-model="preset" class="h-10 rounded-lg border border-line bg-surface px-3">
          <option v-for="p in presets" :key="p" :value="p">{{ t(`reports.period.${p}`) }}</option>
        </select>
      </label>
      <label class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.from') }}</span>
        <input
          :value="filters.from"
          type="date"
          class="h-10 rounded-lg border border-line bg-surface px-3"
          :max="filters.to"
          @change="setDate('from', ($event.target as HTMLInputElement).value)"
        />
      </label>
      <label class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.to') }}</span>
        <input
          :value="filters.to"
          type="date"
          class="h-10 rounded-lg border border-line bg-surface px-3"
          :min="filters.from"
          @change="setDate('to', ($event.target as HTMLInputElement).value)"
        />
      </label>
      <label v-if="branches.length > 1" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('bookings.branch') }}</span>
        <select v-model="filters.branch_id" class="h-10 rounded-lg border border-line bg-surface px-3">
          <option value="">{{ t('reports.all_branches') }}</option>
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b) }}</option>
        </select>
      </label>
      <label v-if="groupable" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.group.label') }}</span>
        <select v-model="filters.group" class="h-10 rounded-lg border border-line bg-surface px-3">
          <option v-for="g in ['day', 'week', 'month', 'branch', 'cashier']" :key="g" :value="g">{{ t(`reports.group.${g}`) }}</option>
        </select>
      </label>
      <div class="ms-auto flex items-center gap-2">
        <button
          v-if="activeCount"
          type="button"
          class="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-ink-soft hover:bg-surface-muted hover:text-ink"
          @click="clearFilters"
        >
          <X class="size-4" />{{ t('reports.filters.clear') }}
        </button>
        <button
          type="button"
          class="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3 hover:bg-surface-muted"
          :aria-expanded="showFilters"
          @click="showFilters = !showFilters"
        >
          <SlidersHorizontal class="size-4" />
          {{ t('reports.filters.button') }}
          <span v-if="activeCount" class="rounded-full bg-primary px-1.5 text-xs font-semibold text-white">{{ activeCount }}</span>
          <ChevronDown class="size-4 transition" :class="showFilters ? 'rotate-180' : ''" />
        </button>
      </div>
    </div>

    <div v-if="showFilters" class="mt-4 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <label v-if="shows('type')" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.filters.type') }}</span>
        <select v-model="filters.type" class="h-10 rounded-lg border border-line bg-surface px-3">
          <option value="">{{ t('reports.filters.any') }}</option>
          <option value="invoice">{{ t('reports.filters.type_invoice') }}</option>
          <option value="credit_note">{{ t('reports.filters.type_credit_note') }}</option>
        </select>
      </label>
      <div v-if="shows('staff')" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.filters.staff') }}</span>
        <RecordPicker v-model:ids="picked.staff.ids" v-model:labels="picked.staff.labels" :lookup="lookup('staff')" />
      </div>
      <div v-if="shows('client')" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.filters.client') }}</span>
        <RecordPicker v-model:ids="picked.client.ids" v-model:labels="picked.client.labels" :lookup="lookup('client')" />
      </div>
      <div v-if="shows('cashier')" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.filters.cashier') }}</span>
        <RecordPicker v-model:ids="picked.cashier.ids" v-model:labels="picked.cashier.labels" :lookup="lookup('cashier')" />
      </div>
      <div v-if="shows('category')" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.filters.category') }}</span>
        <RecordPicker v-model:ids="picked.category.ids" v-model:labels="picked.category.labels" :lookup="lookup('category')" />
      </div>
      <div v-if="shows('kind')" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.filters.kind') }}</span>
        <RecordPicker v-model:ids="kinds.ids" v-model:labels="kinds.labels" :lookup="kindLookup" />
      </div>
      <div v-if="shows('method')" class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('reports.filters.method') }}</span>
        <RecordPicker v-model:ids="methods.ids" v-model:labels="methods.labels" :lookup="methodLookup" />
      </div>
    </div>
  </AppCard>
</template>
