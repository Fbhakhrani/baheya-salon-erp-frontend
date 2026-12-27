<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { inventoryApi } from '@/modules/inventory/api'
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import LotExpiry from '@/modules/inventory/components/LotExpiry.vue'
import { quantity } from '@/modules/inventory/format'
import type { ExpiringLot, Warehouse } from '@/types/api'

/** Lots past their expiry date or reaching it soon, by warehouse: what to use first, return or write off. */
const { t, locale } = useI18n()
const format = useFormat()

const PERIODS = [0, 30, 60, 90, 180] as const
const days = ref<number>(30)
const warehouseId = ref('')
const warehouses = ref<Warehouse[]>([])
const rows = ref<ExpiringLot[] | null>(null)

const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar) || en
const expired = computed(() => (rows.value ?? []).filter((r) => r.status === 'expired'))
/** A lot held in two warehouses is one lot. */
const lotCount = (list: ExpiringLot[]) => new Set(list.map((r) => r.id)).size
const totalValue = (list: ExpiringLot[]) => list.reduce((sum, r) => sum + Number(r.value ?? 0), 0)
const showsValue = computed(() => (rows.value ?? []).some((r) => r.value !== null))

async function load(): Promise<void> {
  rows.value = null
  rows.value = await inventoryApi.expiring(days.value, warehouseId.value)
}

onMounted(async () => {
  warehouses.value = await inventoryApi.warehouses()
  await load()
})
watch([days, warehouseId], load)
</script>

<template>
  <div>
    <PageHeader :title="t('nav.inventory')" />
    <InventoryTabs />

    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="grid gap-1 text-sm">
        <span class="font-medium text-ink-soft">{{ t('lots.within') }}</span>
        <select v-model.number="days" class="h-10 rounded-lg border border-line bg-surface px-3">
          <option v-for="d in PERIODS" :key="d" :value="d">{{ d === 0 ? t('lots.expired_only') : t('lots.days', { n: d }) }}</option>
        </select>
      </label>
      <label class="grid gap-1 text-sm">
        <span class="font-medium text-ink-soft">{{ t('inventory.warehouse') }}</span>
        <select v-model="warehouseId" class="h-10 rounded-lg border border-line bg-surface px-3">
          <option value="">{{ t('lots.all_warehouses') }}</option>
          <option v-for="w in warehouses" :key="w.id" :value="w.id">{{ local(w.name_en, w.name_ar) }}</option>
        </select>
      </label>
      <p v-if="rows" class="ms-auto text-sm text-muted">
        {{ t('lots.summary', { expired: lotCount(expired), all: lotCount(rows) }) }}
        <template v-if="showsValue"> · {{ t('lots.expired_value') }} {{ format.money(totalValue(expired)) }}</template>
      </p>
    </div>

    <AppCard :padded="false">
      <div v-if="!rows" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
      <p v-else-if="!rows.length" class="p-6 text-center text-sm text-muted">{{ t('lots.nothing_expiring') }}</p>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="px-5 py-3 text-start font-semibold">{{ t('inventory.product') }}</th>
              <th class="px-3 py-3 text-start font-semibold">{{ t('lots.lot') }}</th>
              <th class="px-3 py-3 text-start font-semibold">{{ t('lots.expires_on') }}</th>
              <th class="px-3 py-3 text-start font-semibold">{{ t('inventory.warehouse') }}</th>
              <th class="px-3 py-3 text-end font-semibold">{{ t('inventory.quantity') }}</th>
              <th v-if="showsValue" class="px-5 py-3 text-end font-semibold">{{ t('inventory.stock_value') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="`${row.id}-${row.warehouse.id}`" class="border-b border-line last:border-0">
              <td class="px-5 py-2.5">
                <RouterLink :to="{ name: 'inventory.products.edit', params: { id: row.product.id } }" class="font-medium hover:underline">{{
                  local(row.product.name_en, row.product.name_ar)
                }}</RouterLink>
                <span class="block font-mono text-xs text-muted">{{ row.product.code }}</span>
              </td>
              <td class="px-3 py-2.5">
                <RouterLink
                  :to="{ name: 'inventory.lots.show', params: { id: row.id } }"
                  class="font-mono text-xs text-primary hover:underline"
                  dir="ltr"
                  >{{ row.number }}</RouterLink
                >
              </td>
              <td class="px-3 py-2.5"><LotExpiry :expires-on="row.expires_on" :status="row.status" :days-left="row.days_left" /></td>
              <td class="px-3 py-2.5">{{ local(row.warehouse.name_en, row.warehouse.name_ar) }}</td>
              <td class="px-3 py-2.5 text-end tabular-nums" dir="ltr">{{ quantity(row.quantity, row.product.unit, t) }}</td>
              <td v-if="showsValue" class="px-5 py-2.5 text-end tabular-nums" dir="ltr">{{ format.money(row.value ?? 0) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
    <p class="mt-3 text-xs text-muted">{{ t('lots.report_note') }}</p>
  </div>
</template>
