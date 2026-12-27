<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { inventoryApi } from '@/modules/inventory/api'
import InventoryTabs from '@/modules/inventory/components/InventoryTabs.vue'
import { quantity } from '@/modules/inventory/format'
import { useSession } from '@/modules/auth/session'
import type { StockDocument } from '@/types/api'

const props = defineProps<{ id: string }>()

const { t, locale } = useI18n()
const format = useFormat()
const session = useSession()
const document = ref<StockDocument | null>(null)

const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''
// A receipt or return in another currency shows its amounts in that currency, and the SAR value beside.
const currency = computed(() => document.value?.currency ?? 'SAR')
const lineTotal = computed(() => {
  const lines = document.value?.lines
  if (!lines?.length || lines.some((l) => l.unit_cost === null)) return null
  return lines.reduce((sum, l) => sum + Number(l.quantity) * Number(l.unit_cost), 0)
})
const tones = { receipt: 'success', adjustment: 'warning', transfer: 'info', return: 'danger' } as const

onMounted(async () => {
  document.value = await inventoryApi.document(props.id)
})
</script>

<template>
  <div>
    <PageHeader :title="document?.code ?? ''" :subtitle="document ? t(`inventory.types.${document.type}`) : undefined">
      <template #actions>
        <template v-if="document?.type === 'receipt' && document.supplier_id">
          <AppButton
            v-if="session.can('purchasing.order')"
            :to="{ name: 'purchasing.return', query: { supplier: document.supplier_id, receipt: document.id } }"
          >
            {{ t('purchasing.return.title') }}
          </AppButton>
          <AppButton v-if="session.can('purchasing.pay')" :to="{ name: 'purchasing.landed.create', query: { receipt: document.id } }">
            {{ t('purchasing.landed.new') }}
          </AppButton>
        </template>
        <AppButton :to="{ name: 'inventory.operations' }">{{ t('common.back') }}</AppButton>
      </template>
    </PageHeader>
    <InventoryTabs />

    <PageLoader v-if="!document" />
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
          <div v-if="currency !== 'SAR'">
            <dt class="text-muted">{{ t('currency.currency') }}</dt>
            <dd class="mt-1 tabular-nums" dir="ltr">
              {{ currency }} · {{ t('currency.rate') }} {{ Number(document.exchange_rate) }}
              <span v-if="lineTotal !== null" class="ms-1 text-muted"
                >= {{ format.money(lineTotal * Number(document.exchange_rate)) }}</span
              >
            </dd>
          </div>
          <div v-if="document.reference">
            <dt class="text-muted">{{ t('inventory.supplier_reference') }}</dt>
            <dd class="mt-1" dir="ltr">{{ document.reference }}</dd>
          </div>
          <div v-if="document.links?.bill">
            <dt class="text-muted">{{ document.links.bill.kind === 'debit_note' ? t('purchasing.debit_note') : t('purchasing.bill') }}</dt>
            <dd class="mt-1">
              <RouterLink
                :to="{ name: 'accounting.bill', params: { id: document.links.bill.id } }"
                class="font-mono text-primary hover:underline"
              >
                {{ document.links.bill.code }}
              </RouterLink>
              <span class="ms-2 text-muted tabular-nums">{{
                format.money(document.links.bill.total, document.links.bill.currency ?? 'SAR')
              }}</span>
            </dd>
          </div>
          <div v-if="document.links?.order">
            <dt class="text-muted">{{ t('purchasing.orders.order') }}</dt>
            <dd class="mt-1">
              <RouterLink
                :to="{ name: 'purchasing.order', params: { id: document.links.order.id } }"
                class="font-mono text-primary hover:underline"
              >
                {{ document.links.order.code }}
              </RouterLink>
            </dd>
          </div>
          <div v-if="document.links?.return_of">
            <dt class="text-muted">{{ t('purchasing.return.of_receipt') }}</dt>
            <dd class="mt-1">
              <RouterLink
                :to="{ name: 'inventory.operations.show', params: { id: document.links.return_of.id } }"
                class="font-mono text-primary hover:underline"
              >
                {{ document.links.return_of.code }}
              </RouterLink>
            </dd>
          </div>
          <div v-if="document.links?.returns.length">
            <dt class="text-muted">{{ t('purchasing.return.returns') }}</dt>
            <dd class="mt-1 flex flex-wrap gap-2">
              <RouterLink
                v-for="r in document.links.returns"
                :key="r.id"
                :to="{ name: 'inventory.operations.show', params: { id: r.id } }"
                class="font-mono text-primary hover:underline"
                >{{ r.code }}</RouterLink
              >
            </dd>
          </div>
          <div v-if="document.links?.landed_costs.length">
            <dt class="text-muted">{{ t('purchasing.tabs.landed') }}</dt>
            <dd class="mt-1 flex flex-wrap gap-2">
              <RouterLink
                v-for="c in document.links.landed_costs"
                :key="c.id"
                :to="{ name: 'purchasing.landed.show', params: { id: c.id } }"
                class="font-mono text-primary hover:underline"
                >{{ c.code }}</RouterLink
              >
            </dd>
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
              <th
                v-if="['receipt', 'return'].includes(document.type) && document.lines?.[0]?.unit_cost !== null"
                class="px-5 py-2.5 text-end font-semibold"
              >
                {{ t('inventory.line_total') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(line, i) in document.lines" :key="i" class="border-b border-line last:border-0">
              <td class="px-5 py-2.5">
                <RouterLink
                  :to="{ name: 'inventory.products.edit', params: { id: line.product.id } }"
                  class="font-medium hover:underline"
                  >{{ local(line.product.name_en, line.product.name_ar) }}</RouterLink
                >
                <span v-if="line.lot_number" class="mt-0.5 block text-xs text-muted">
                  {{ t('lots.lot') }} <span class="font-mono" dir="ltr">{{ line.lot_number }}</span>
                  <template v-if="line.expires_on"> · {{ t('lots.expires') }} {{ format.date(line.expires_on) }}</template>
                </span>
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
              <td v-if="['receipt', 'return'].includes(document.type) && line.unit_cost !== null" class="px-5 py-2.5 text-end" dir="ltr">
                {{ format.money(Number(line.quantity) * Number(line.unit_cost), currency) }}
              </td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </div>
</template>
