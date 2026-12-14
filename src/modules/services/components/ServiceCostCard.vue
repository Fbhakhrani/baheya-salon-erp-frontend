<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CommissionBadge from '@/components/commission/CommissionBadge.vue'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import { servicesApi } from '@/modules/services/api'
import type { ServiceCostRow } from '@/types/api'

/**
 * Standard cost and margin of a service at each branch offering it, for the average
 * staff member or for one person. Amounts are before VAT.
 */
const props = defineProps<{
  serviceId: string
  /** People who do the service, to see the cost if one of them does it. */
  staff: { id: string; name: string }[]
  /** Changes when the service is saved, to reload. */
  version: number
}>()

const { t, locale } = useI18n()
const format = useFormat()

const staffId = ref<string | null>(null)
const rows = ref<ServiceCostRow[] | null>(null)
const includeSalary = ref(false)
const includeOverheads = ref(false)

async function load(): Promise<void> {
  const result = await servicesApi.costing(props.serviceId, staffId.value)
  rows.value = result.data
  includeSalary.value = result.include_salary
  includeOverheads.value = result.include_overheads
}

watch([staffId, () => props.version], load, { immediate: true })

const name = (b: { name_en: string; name_ar: string }) => (locale.value === 'ar' ? b.name_ar : b.name_en)

/** Why a salary or overhead figure is zero, shown under the table. */
const notes = computed(() => {
  const reasons = new Set<string>()
  for (const row of rows.value ?? []) {
    for (const part of [row.salary, row.overhead]) {
      if (part && part.per_minute === null) reasons.add(part.basis)
    }
  }
  return [...reasons]
})

const marginTone = (percent: string | null) =>
  percent === null ? 'text-muted' : Number(percent) < 30 ? 'text-danger' : Number(percent) < 50 ? 'text-warning' : 'text-success'
</script>

<template>
  <AppCard :title="t('costing.title')" :padded="false">
    <template #actions>
      <label class="flex items-center gap-2 text-sm text-muted">
        {{ t('costing.done_by') }}
        <select v-model="staffId" class="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
          <option :value="null">{{ t('costing.standard') }}</option>
          <option v-for="person in staff" :key="person.id" :value="person.id">{{ person.name }}</option>
        </select>
      </label>
    </template>

    <div class="overflow-x-auto">
      <table v-if="rows" class="w-full text-sm whitespace-nowrap">
        <thead>
          <tr class="border-b border-line text-xs text-muted">
            <th class="px-5 py-2.5 text-start font-semibold">{{ t('nav.branches') }}</th>
            <th class="px-3 py-2.5 text-end font-semibold">{{ t('costing.price_before_vat') }}</th>
            <th class="px-3 py-2.5 text-end font-semibold">{{ t('costing.materials') }}</th>
            <th class="px-3 py-2.5 text-end font-semibold">{{ t('costing.commission') }}</th>
            <th v-if="includeSalary" class="px-3 py-2.5 text-end font-semibold">{{ t('costing.salary') }}</th>
            <th v-if="includeOverheads" class="px-3 py-2.5 text-end font-semibold">{{ t('costing.overhead') }}</th>
            <th class="px-3 py-2.5 text-end font-semibold">{{ t('costing.total') }}</th>
            <th class="px-5 py-2.5 text-end font-semibold">{{ t('costing.margin') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.branch.id" class="border-b border-line last:border-0">
            <td class="px-5 py-2.5 font-medium">{{ name(row.branch) }}</td>
            <td class="px-3 py-2.5 text-end" dir="ltr">{{ format.money(row.net_price) }}</td>
            <td class="px-3 py-2.5 text-end text-muted" dir="ltr">{{ format.money(row.materials) }}</td>
            <td class="px-3 py-2.5 text-end">
              <span class="block" dir="ltr">{{ format.money(row.commission.amount) }}</span>
              <CommissionBadge :rate="row.commission.rate" class="text-xs" />
            </td>
            <td v-if="includeSalary" class="px-3 py-2.5 text-end" dir="ltr">{{ format.money(row.salary?.amount ?? 0) }}</td>
            <td v-if="includeOverheads" class="px-3 py-2.5 text-end" dir="ltr">{{ format.money(row.overhead?.amount ?? 0) }}</td>
            <td class="px-3 py-2.5 text-end font-medium" dir="ltr">{{ format.money(row.total) }}</td>
            <td class="px-5 py-2.5 text-end font-semibold" :class="marginTone(row.margin_percent)">
              <span class="block" dir="ltr">{{ format.money(row.margin) }}</span>
              <span v-if="row.margin_percent !== null" class="text-xs" dir="ltr">{{ row.margin_percent }}%</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ul class="space-y-1 border-t border-line px-5 py-3 text-xs text-muted">
      <li>{{ t('costing.materials_from_recipe') }}</li>
      <li v-if="!includeSalary || !includeOverheads">{{ t('costing.not_included') }}</li>
      <li v-for="note in notes" :key="note" class="text-warning">{{ t(`costing.basis.${note}`) }}</li>
    </ul>
  </AppCard>
</template>
