<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { inventoryApi } from '@/modules/inventory/api'
import LotExpiry from '@/modules/inventory/components/LotExpiry.vue'
import { quantity } from '@/modules/inventory/format'
import type { LotHistory } from '@/types/api'

/** One lot: where it came from, where it went, and what is left of it in each warehouse. */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const format = useFormat()

const history = ref<LotHistory | null>(null)
const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar) || en
const left = computed(() => (history.value?.moves ?? []).reduce((sum, m) => sum + Number(m.quantity), 0))

onMounted(async () => {
  history.value = await inventoryApi.lot(props.id)
})
</script>

<template>
  <div>
    <div v-if="!history" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
    <template v-else>
      <PageHeader :title="`${t('lots.lot')} ${history.lot.number}`" />
      <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <RouterLink :to="{ name: 'inventory.products.edit', params: { id: history.lot.product.id } }" class="font-medium hover:underline">{{
          local(history.lot.product.name_en, history.lot.product.name_ar)
        }}</RouterLink>
        <LotExpiry :expires-on="history.lot.expires_on" :status="history.lot.status" :days-left="history.lot.days_left" />
        <span class="text-muted"
          >{{ t('lots.left') }}
          <span class="font-medium text-ink" dir="ltr">{{ quantity(String(left), history.lot.product.unit, t) }}</span></span
        >
      </div>

      <AppCard :padded="false">
        <p v-if="!history.moves.length" class="p-6 text-center text-sm text-muted">{{ t('lots.no_moves') }}</p>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('lots.date') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('lots.move') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('inventory.warehouse') }}</th>
                <th class="px-3 py-2.5 text-end font-semibold">{{ t('inventory.quantity') }}</th>
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('lots.by') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="move in history.moves" :key="move.id" class="border-b border-line last:border-0">
                <td class="px-5 py-2.5 text-muted">{{ format.dateTime(move.at) }}</td>
                <td class="px-3 py-2.5">
                  {{ t(`lots.events.${move.event}`) }}
                  <RouterLink
                    v-if="move.reference && (move.document_id || move.invoice_id)"
                    :to="
                      move.document_id
                        ? { name: 'inventory.operations.show', params: { id: move.document_id } }
                        : { name: 'invoice', params: { id: move.invoice_id } }
                    "
                    class="ms-1 font-mono text-xs text-primary hover:underline"
                    >{{ move.reference }}</RouterLink
                  >
                  <span v-else-if="move.reference" class="ms-1 font-mono text-xs text-muted">{{ move.reference }}</span>
                </td>
                <td class="px-3 py-2.5">{{ local(move.warehouse.name_en, move.warehouse.name_ar) }}</td>
                <td class="px-3 py-2.5 text-end font-medium" :class="Number(move.quantity) < 0 ? 'text-danger' : 'text-success'" dir="ltr">
                  {{ Number(move.quantity) > 0 ? '+' : '' }}{{ quantity(move.quantity, history.lot.product.unit, t) }}
                </td>
                <td class="px-5 py-2.5 text-muted">{{ move.user ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>
    </template>
  </div>
</template>
