<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import { inventoryApi } from '@/modules/inventory/api'
import LotExpiry from '@/modules/inventory/components/LotExpiry.vue'
import { quantity } from '@/modules/inventory/format'
import type { ProductLots, StockUnit } from '@/types/api'

/** A product's stock by lot, earliest expiry first, and what is held in no lot. */
const props = defineProps<{ productId: string; unit: StockUnit }>()

const { t, locale } = useI18n()
const data = ref<ProductLots | null>(null)
const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar) || en

onMounted(async () => {
  data.value = await inventoryApi.lots(props.productId)
})
</script>

<template>
  <AppCard v-if="data && (data.tracks_lots || data.lots.length)" :title="t('lots.title')" :padded="false">
    <p v-if="!data.lots.length && !data.no_lot.length" class="p-5 text-sm text-muted">{{ t('lots.none') }}</p>
    <ul class="divide-y divide-line text-sm">
      <li v-for="lot in data.lots" :key="lot.id" class="px-5 py-3">
        <div class="flex items-start justify-between gap-3">
          <RouterLink
            :to="{ name: 'inventory.lots.show', params: { id: lot.id } }"
            class="font-mono text-xs font-medium text-primary hover:underline"
            dir="ltr"
            >{{ lot.number }}</RouterLink
          >
          <span class="font-semibold tabular-nums" dir="ltr">{{ quantity(lot.quantity, unit, t) }}</span>
        </div>
        <LotExpiry class="mt-1 text-xs text-ink-soft" :expires-on="lot.expires_on" :status="lot.status" :days-left="lot.days_left" />
        <p v-if="lot.warehouses.length > 1" class="mt-1 text-xs text-muted">
          <span v-for="(w, i) in lot.warehouses" :key="w.id"
            >{{ i ? ' · ' : '' }}{{ local(w.name_en, w.name_ar) }} <span dir="ltr">{{ Number(w.quantity) }}</span></span
          >
        </p>
        <p v-else-if="lot.warehouses[0]" class="mt-1 text-xs text-muted">
          {{ local(lot.warehouses[0].name_en, lot.warehouses[0].name_ar) }}
        </p>
      </li>
      <li v-for="w in data.no_lot" :key="`none-${w.id}`" class="flex items-start justify-between gap-3 px-5 py-3">
        <span>
          <span class="font-medium">{{ t('lots.no_lot') }}</span>
          <span class="block text-xs text-muted">{{ local(w.name_en, w.name_ar) }} · {{ t('lots.no_lot_hint') }}</span>
        </span>
        <span class="font-semibold tabular-nums" :class="{ 'text-danger': Number(w.quantity) < 0 }" dir="ltr">{{
          quantity(w.quantity, unit, t)
        }}</span>
      </li>
    </ul>
  </AppCard>
</template>
