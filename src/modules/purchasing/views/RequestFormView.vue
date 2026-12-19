<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type OpenRow } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import SupplierSelect from '../components/SupplierSelect.vue'
import { money2 } from '@/app/money'
import { formErrors } from '../shared'

/** Asking for a supplier to be paid, for some of their open bills or as an advance. */
const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const { amount } = useBooks()

const saving = ref(false)
const errors = ref<Record<string, string>>({})
const bills = ref<OpenRow[]>([])
const form = reactive({ supplier_id: null as string | null, amount: '', needed_by: '', reason: '' })
/** bill id => amount asked for it */
const shares = ref<Record<string, string>>({})
const cents = (v: string | number) => Math.round(Number(v || 0) * 100)
const allocated = computed(() => Object.values(shares.value).reduce((s, v) => s + cents(v), 0) / 100)

watch(
  () => form.supplier_id,
  async (id) => {
    shares.value = {}
    bills.value = id ? ((await purchasingApi.openItems(id).catch(() => null))?.bills ?? []) : []
  },
)

function toggle(b: OpenRow): void {
  const next = { ...shares.value }
  if (next[b.id]) delete next[b.id]
  else next[b.id] = money2(b.balance)
  shares.value = next
  form.amount = money2(allocated.value)
}

async function submit(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const done = await purchasingApi.createRequest({
      supplier_id: form.supplier_id ?? '',
      amount: form.amount,
      needed_by: form.needed_by || null,
      reason: form.reason || null,
      bills: Object.entries(shares.value)
        .filter(([, v]) => cents(v) > 0)
        .map(([bill_id, v]) => ({ bill_id, amount: money2(v) })),
    })
    toast.success(t('purchasing.requests.sent', { code: done.code }))
    await router.replace({ name: 'purchasing.request', params: { id: done.id } })
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <PageHeader :title="t('purchasing.requests.new')" :subtitle="t('purchasing.requests.intro')">
      <template #actions>
        <AppButton :to="{ name: 'purchasing.requests' }">{{ t('common.cancel') }}</AppButton>
        <AppButton type="submit" variant="primary" :loading="saving" :disabled="!form.supplier_id">{{
          t('purchasing.requests.send')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />
    <div class="space-y-6">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SupplierSelect v-model="form.supplier_id" :error="errors.supplier_id" />
          <AppInput
            v-model="form.amount"
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            :label="t('purchasing.amount')"
            :error="errors.amount"
            required
          />
          <AppInput v-model="form.needed_by" type="date" :label="t('purchasing.requests.needed_by')" :error="errors.needed_by" />
        </div>
        <AppTextarea v-model="form.reason" class="mt-4" :label="t('purchasing.requests.reason')" :error="errors.reason" />
      </AppCard>
      <AppCard v-if="form.supplier_id" :title="t('purchasing.requests.for_bills')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="w-10" />
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.bill') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.due') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.owed') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.requests.asked') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="b in bills" :key="b.id">
              <td class="ps-4">
                <input
                  type="checkbox"
                  class="size-4"
                  :checked="!!shares[b.id]"
                  :aria-label="t('purchasing.payments.pick_bill', { code: b.code })"
                  @change="toggle(b)"
                />
              </td>
              <td class="px-4 py-2.5 font-mono text-xs">
                {{ b.code }} <span class="text-muted">{{ b.number }}</span>
              </td>
              <td class="px-4 py-2.5">{{ b.due_date ? format.date(b.due_date) : '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(b.balance) }}</td>
              <td class="px-4 py-2 text-end">
                <input
                  v-model="shares[b.id]"
                  type="number"
                  min="0"
                  step="0.01"
                  dir="ltr"
                  class="h-9 w-28 rounded-lg border border-line px-2 text-end"
                  :aria-label="t('purchasing.requests.asked')"
                />
              </td>
            </tr>
            <tr v-if="!bills.length">
              <td colspan="5" class="px-4 py-6 text-center text-muted">{{ t('purchasing.requests.no_bills') }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </form>
</template>
