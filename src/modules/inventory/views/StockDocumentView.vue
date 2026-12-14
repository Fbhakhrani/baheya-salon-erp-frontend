<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { inventoryApi } from '@/modules/inventory/api'
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import { quantity } from '@/modules/inventory/format'
import type { StockDocument } from '@/types/api'

const props = defineProps<{ id: string }>()

const { t, locale } = useI18n()
const format = useFormat()
const document = ref<StockDocument | null>(null)

const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''
const tones = { receipt: 'success', adjustment: 'warning', transfer: 'info' } as const

onMounted(async () => {
  document.value = await inventoryApi.document(props.id)
})
</script>

<template>
  <div>
    <PageHeader :title="document?.code ?? ''" :subtitle="document ? t(`inventory.types.${document.type}`) : undefined">
      <template #actions>
        <AppButton :to="{ name: 'inventory.operations' }">{{ t('common.back') }}</AppButton>
      </template>
    </PageHeader>
    <InventoryTabs />

    <div v-if="!document" class="grid h-64 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
    <div v-else class="space-y-6">
      <AppCard>
        <dl class="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt class="text-muted">{{ t('inventory.operation') }}</dt>
            <dd class="mt-1">
              <AppBadge :tone="tones[document.type]">{{ t(`inventory.types.${document.type}`) }}</AppBadge>
            </dd>
          </div>
          <div>
            <dt class="text-muted">{{ document.type === 'transfer' ? t('inventory.from_to') : t('inventory.warehouse') }}</dt>
            <dd class="mt-1 font-medium">
              {{ local(document.warehouse?.name_en, document.warehouse?.name_ar) }}
              <template v-if="document.to_warehouse"> → {{ local(document.to_warehouse.name_en, document.to_warehouse.name_ar) }}</template>
            </dd>
          </div>
          <div>
            <dt class="text-muted">{{ t('inventory.date') }}</dt>
            <dd class="mt-1">
              {{ format.date(document.document_date) }} <span class="text-xs text-muted">{{ format.hijri(document.document_date) }}</span>
            </dd>
          </div>
          <div>
            <dt class="text-muted">{{ t('inventory.by') }}</dt>
            <dd class="mt-1">{{ document.user ?? '—' }}</dd>
          </div>
          <div v-if="document.supplier">
            <dt class="text-muted">{{ t('inventory.supplier') }}</dt>
            <dd class="mt-1">{{ document.supplier }}</dd>
          </div>
          <div v-if="document.reference">
            <dt class="text-muted">{{ t('inventory.supplier_reference') }}</dt>
            <dd class="mt-1" dir="ltr">{{ document.reference }}</dd>
          </div>
          <div v-if="document.notes" class="sm:col-span-2">
            <dt class="text-muted">{{ t('inventory.notes') }}</dt>
            <dd class="mt-1">{{ document.notes }}</dd>
          </div>
        </dl>
      </AppCard>

      <AppCard :title="t('inventory.products')" :padded="false">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="px-5 py-2.5 text-start font-semibold">{{ t('inventory.product') }}</th>
              <th class="px-3 py-2.5 text-end font-semibold">
                {{ document.type === 'adjustment' ? t('inventory.counted') : t('inventory.quantity') }}
              </th>
              <th class="px-3 py-2.5 text-end font-semibold">
                {{ document.type === 'adjustment' ? t('inventory.difference') : t('inventory.in_stock_units') }}
              </th>
              <th v-if="document.type === 'receipt' && document.lines?.[0]?.unit_cost !== null" class="px-5 py-2.5 text-end font-semibold">
                {{ t('inventory.line_total') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="line in document.lines" :key="line.product.id" class="border-b border-line last:border-0">
              <td class="px-5 py-2.5">
                <RouterLink
                  :to="{ name: 'inventory.products.edit', params: { id: line.product.id } }"
                  class="font-medium hover:underline"
                  >{{ local(line.product.name_en, line.product.name_ar) }}</RouterLink
                >
              </td>
              <td class="px-3 py-2.5 text-end" dir="ltr">
                {{ Number(line.quantity).toLocaleString('en') }}
                {{
                  line.in_purchase_units
                    ? local(line.product.purchase_unit_en, line.product.purchase_unit_ar)
                    : t(`inventory.units.${line.product.unit}`)
                }}
              </td>
              <td class="px-3 py-2.5 text-end" :class="{ 'text-danger': Number(line.stock_quantity) < 0 }" dir="ltr">
                {{ quantity(line.stock_quantity, line.product.unit, t) }}
              </td>
              <td v-if="document.type === 'receipt' && line.unit_cost !== null" class="px-5 py-2.5 text-end" dir="ltr">
                {{ format.money(Number(line.quantity) * Number(line.unit_cost)) }}
              </td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </div>
</template>
