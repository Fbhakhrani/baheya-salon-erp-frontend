<script setup lang="ts">
import { Ban, ExternalLink } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type PaymentDetail } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { formErrors } from '../shared'

/** A payment made to a supplier: the bills it settled, its advance, and voiding it. */
const props = defineProps<{ id: string }>()

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, inCurrency } = useBooks()

const payment = ref<PaymentDetail | null>(null)
const saving = ref(false)

onMounted(async () => {
  payment.value = await purchasingApi.payment(props.id)
})

async function voidIt(): Promise<void> {
  if (!payment.value || !(await ask.confirm(t('purchasing.payments.void_confirm', { code: payment.value.code })))) return
  saving.value = true
  try {
    await purchasingApi.voidPayment(payment.value.id)
    toast.success(t('purchasing.payments.voided'))
    await router.replace({ name: 'purchasing.payments' })
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageLoader v-if="!payment" />
  <div v-else-if="payment">
    <PageHeader :title="payment.code" :subtitle="local(payment.supplier.name_en, payment.supplier.name_ar)">
      <template #actions>
        <AppButton v-if="payment.entry" :icon="ExternalLink" :to="{ name: 'accounting.journal', params: { id: payment.entry.id } }">
          {{ payment.entry.code }}
        </AppButton>
        <AppButton :to="{ name: 'purchasing.account', query: { supplier: payment.supplier_id } }">{{
          t('purchasing.tabs.account')
        }}</AppButton>
        <AppButton v-if="session.can('purchasing.pay')" variant="danger" :icon="Ban" :loading="saving" @click="voidIt">
          {{ t('purchasing.payments.void') }}
        </AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />
    <div class="space-y-6">
      <AppCard>
        <dl class="grid gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.date') }}</dt>
            <dd>{{ format.date(payment.date) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.payments.paid_from') }}</dt>
            <dd>{{ local(payment.account.name_en, payment.account.name_ar) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.reference') }}</dt>
            <dd class="font-mono">{{ payment.reference || '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.amount') }}</dt>
            <dd class="font-semibold tabular-nums">{{ inCurrency(payment.amount, payment.currency) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.payments.allocated') }}</dt>
            <dd class="tabular-nums">{{ inCurrency(payment.allocated, payment.currency) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.payments.advance') }}</dt>
            <dd class="tabular-nums">{{ inCurrency(payment.unallocated, payment.currency, true) }}</dd>
          </div>
        </dl>
        <p v-if="payment.notes" class="mt-4 text-sm whitespace-pre-line text-ink-soft">{{ payment.notes }}</p>
      </AppCard>
      <AppCard :title="t('purchasing.payments.bills_settled')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.bill') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.invoice_no') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.date') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.total') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.payments.this_payment') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="a in payment.allocations" :key="a.id">
              <td class="px-4 py-2.5">
                <RouterLink
                  :to="{ name: 'accounting.bill', params: { id: a.bill.id } }"
                  class="font-mono text-xs text-primary hover:underline"
                >
                  {{ a.bill.code }}
                </RouterLink>
              </td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ a.bill.number || '—' }}</td>
              <td class="px-4 py-2.5">{{ format.date(a.bill.bill_date) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ inCurrency(a.bill.total, payment.currency) }}</td>
              <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ inCurrency(a.amount, payment.currency) }}</td>
            </tr>
            <tr v-if="!payment.allocations.length">
              <td colspan="5" class="px-4 py-6 text-center text-muted">{{ t('purchasing.payments.all_advance') }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </div>
</template>
