<script setup lang="ts">
import CurrencyPicker from '@/modules/accounting/currency/CurrencyPicker.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { today, useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type ReceiptOption } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import SupplierSelect from '../components/SupplierSelect.vue'
import { formErrors } from '../shared'

/**
 * Freight, customs or clearing charged on a receipt's goods. The cost is spread over the goods by
 * value or quantity; what is still in stock becomes dearer and the agent's bill is made at once.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const { local, inCurrency } = useBooks()

const saving = ref(false)
const errors = ref<Record<string, string>>({})
const receipts = ref<ReceiptOption[]>([])
const search = ref('')
const form = reactive({
  receipt_id: null as string | null,
  supplier_id: null as string | null,
  date: today(),
  description: '',
  amount: '',
  vat_rate: 15,
  split_by: 'value',
  reference: '',
  currency: 'SAR',
  exchange_rate: '1',
})

const receipt = computed(() => receipts.value.find((r) => r.id === form.receipt_id) ?? null)
/** Roughly how the cost will be spread (the server rounds and settles the last cent). */
const preview = computed(() => {
  const r = receipt.value
  if (!r) return []
  const weights = r.lines.map((l) => Number(form.split_by === 'value' ? l.amount : l.quantity))
  const total = weights.reduce((s, w) => s + w, 0)
  return r.lines.map((l, i) => ({ ...l, share: total ? (Number(form.amount || 0) * (weights[i] ?? 0)) / total : 0 }))
})

async function findReceipts(): Promise<void> {
  receipts.value = await purchasingApi.receipts({ q: search.value }).catch(() => [])
}

onMounted(async () => {
  await findReceipts()
  const wanted = String(route.query.receipt ?? '')
  if (wanted && receipts.value.some((r) => r.id === wanted)) form.receipt_id = wanted
})
watch(search, () => findReceipts())

async function submit(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const done = await purchasingApi.createLandedCost({
      ...form,
      reference: form.reference || null,
      exchange_rate: form.currency === 'SAR' ? null : form.exchange_rate,
    })
    toast.success(t('purchasing.landed.saved', { code: done.code }))
    await router.replace({ name: 'purchasing.landed.show', params: { id: done.id } })
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <PageHeader :title="t('purchasing.landed.new')" :subtitle="t('purchasing.landed.intro')">
      <template #actions>
        <AppButton :to="{ name: 'purchasing.landed' }">{{ t('common.cancel') }}</AppButton>
        <AppButton type="submit" variant="primary" :loading="saving" :disabled="!form.receipt_id">{{
          t('purchasing.landed.post')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />
    <div class="space-y-6">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AppInput v-model.lazy="search" type="search" :label="t('purchasing.landed.find_receipt')" dir="ltr" />
          <AppSelect
            v-model="form.receipt_id"
            :label="t('purchasing.landed.receipt')"
            :placeholder="t('purchasing.landed.choose_receipt')"
            :options="
              receipts.map((r) => ({
                value: r.id,
                label: `${r.code} · ${format.date(r.document_date)} · ${local(r.supplier_en, r.supplier_ar) || '—'} · ${inCurrency(r.total, r.currency)}`,
              }))
            "
            :error="errors.receipt_id"
            required
          />
          <SupplierSelect
            v-model="form.supplier_id"
            :label="t('purchasing.landed.charged_by')"
            :error="errors.supplier_id"
            @supplier="(s) => s?.currency && (form.currency = s.currency)"
          />
          <AppInput v-model="form.date" type="date" :label="t('purchasing.date')" :error="errors.date" />
          <AppInput v-model="form.description" :label="t('purchasing.landed.description')" :error="errors.description" required />
          <AppInput
            v-model="form.amount"
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            :label="t('purchasing.landed.before_vat')"
            :error="errors.amount"
            required
          />
          <CurrencyPicker v-model:currency="form.currency" v-model:rate="form.exchange_rate" :errors="errors" />
          <AppSelect
            v-model="form.vat_rate"
            :label="t('purchasing.vat')"
            :options="[
              { value: 15, label: '15%' },
              { value: 0, label: '0%' },
            ]"
          />
          <AppSelect
            v-model="form.split_by"
            :label="t('purchasing.landed.split_by')"
            :options="[
              { value: 'value', label: t('purchasing.landed.by_value') },
              { value: 'quantity', label: t('purchasing.landed.by_quantity') },
            ]"
          />
          <AppInput v-model="form.reference" :label="t('purchasing.landed.invoice_no')" dir="ltr" :error="errors.reference" />
        </div>
      </AppCard>
      <AppCard v-if="receipt" :title="t('purchasing.landed.shares')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('inventory.product') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('inventory.quantity') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('inventory.line_total') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.landed.share') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="l in preview" :key="l.product_id">
              <td class="px-4 py-2.5">{{ local(l.name_en, l.name_ar) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ Number(l.quantity) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ inCurrency(l.amount, receipt.currency) }}</td>
              <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ inCurrency(l.share, form.currency) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="border-t border-line px-4 py-3 text-xs text-muted">{{ t('purchasing.landed.books_note') }}</p>
      </AppCard>
    </div>
  </form>
</template>
