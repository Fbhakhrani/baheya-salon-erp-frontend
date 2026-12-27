<script setup lang="ts">
import { toBase } from '@/modules/accounting/currency'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useFormat } from '@/composables/useFormat'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type LandedCostDetail } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'

/** A landed cost: how it was spread over the receipt's products, with its receipt and bill. */
const props = defineProps<{ id: string }>()

const { t } = useI18n()
const format = useFormat()
const { local, amount, inCurrency } = useBooks()

const cost = ref<LandedCostDetail | null>(null)
onMounted(async () => {
  cost.value = await purchasingApi.landedCost(props.id)
})
</script>

<template>
  <PageLoader v-if="!cost" />
  <div v-else-if="cost">
    <PageHeader :title="cost.code" :subtitle="cost.description">
      <template #actions>
        <AppButton :to="{ name: 'inventory.operations.show', params: { id: cost.receipt_id } }">{{ cost.receipt.code }}</AppButton>
        <AppButton v-if="cost.bill" :to="{ name: 'accounting.bill', params: { id: cost.bill.id } }">{{ cost.bill.code }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />
    <div class="space-y-6">
      <AppCard>
        <dl class="grid gap-4 text-sm sm:grid-cols-3 lg:grid-cols-5">
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.date') }}</dt>
            <dd>{{ format.date(cost.date) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.landed.charged_by') }}</dt>
            <dd>{{ local(cost.supplier.name_en, cost.supplier.name_ar) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.landed.before_vat') }}</dt>
            <dd class="font-semibold tabular-nums">
              {{ inCurrency(cost.amount, cost.currency) }}
              <span v-if="cost.currency && cost.currency !== 'SAR'" class="block text-xs font-normal text-muted" dir="ltr">
                {{ t('currency.rate') }} {{ Number(cost.exchange_rate) }} = {{ amount(toBase(cost.amount, cost.exchange_rate)) }} SAR
              </span>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.landed.split_by') }}</dt>
            <dd>{{ t(`purchasing.landed.by_${cost.split_by}`) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.reference') }}</dt>
            <dd class="font-mono">{{ cost.reference || '—' }}</dd>
          </div>
        </dl>
      </AppCard>
      <AppCard :title="t('purchasing.landed.shares')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('inventory.product') }}</th>
              <th class="px-4 py-3 text-end font-medium">
                {{ t('purchasing.landed.share') }}<template v-if="cost.currency && cost.currency !== 'SAR'"> (SAR)</template>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="s in cost.shares" :key="s.product_id">
              <td class="px-4 py-2.5">{{ s.product ? local(s.product.name_en, s.product.name_ar) : '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(s.amount) }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </div>
</template>
