<script setup lang="ts">
import { Banknote, CheckCircle2, XCircle } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type RequestDetail } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { formErrors, requestTone } from '../shared'

/**
 * A payment request: someone with approval rights other than the requester (the owner excepted)
 * approves or rejects it; Accounts then pays it from the payment screen.
 */
const props = defineProps<{ id: string }>()

const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount } = useBooks()

const request = ref<RequestDetail | null>(null)
const saving = ref(false)
const mine = computed(() => request.value?.requested_by === session.user?.id)

onMounted(async () => {
  request.value = await purchasingApi.request(props.id)
})

/** Runs a change to the request and shows the result. */
async function change(action: () => Promise<RequestDetail>, done?: string): Promise<void> {
  saving.value = true
  try {
    request.value = await action()
    if (done) toast.success(done)
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

async function decide(approve: boolean): Promise<void> {
  if (!request.value) return
  const id = request.value.id
  const note = approve ? '' : await ask.note(t('purchasing.requests.reject_reason'), { required: true })
  if (note === null) return
  await change(
    () => purchasingApi.decideRequest(id, approve, note || null),
    t(approve ? 'purchasing.requests.approved' : 'purchasing.requests.rejected'),
  )
}

async function cancel(): Promise<void> {
  if (!request.value || !(await ask.confirm(t('purchasing.requests.cancel_confirm')))) return
  const id = request.value.id
  await change(() => purchasingApi.cancelRequest(id))
}
</script>

<template>
  <PageLoader v-if="!request" />
  <div v-else-if="request">
    <PageHeader :title="request.code" :subtitle="local(request.supplier.name_en, request.supplier.name_ar)">
      <template #actions>
        <AppBadge :tone="requestTone[request.status]">{{ t(`purchasing.requests.status.${request.status}`) }}</AppBadge>
        <template v-if="request.status === 'pending' && session.can('purchasing.approve') && (!mine || session.user?.is_owner)">
          <AppButton variant="primary" :icon="CheckCircle2" :loading="saving" @click="decide(true)">{{
            t('purchasing.requests.approve')
          }}</AppButton>
          <AppButton variant="danger" :icon="XCircle" :loading="saving" @click="decide(false)">{{
            t('purchasing.requests.reject')
          }}</AppButton>
        </template>
        <AppButton
          v-if="request.status === 'approved' && session.can('purchasing.pay')"
          variant="primary"
          :icon="Banknote"
          :to="{ name: 'purchasing.payment.create', query: { request: request.id } }"
        >
          {{ t('purchasing.requests.pay') }}
        </AppButton>
        <AppButton
          v-if="request.status === 'paid' && request.payment"
          :to="{ name: 'purchasing.payment', params: { id: request.payment.id } }"
        >
          {{ request.payment.code }}
        </AppButton>
        <AppButton
          v-if="['pending', 'approved'].includes(request.status) && (mine || session.can('purchasing.approve'))"
          variant="ghost"
          :loading="saving"
          @click="cancel"
        >
          {{ t('purchasing.requests.cancel') }}
        </AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <div class="space-y-6">
      <AppCard>
        <p v-if="request.status === 'pending' && mine && !session.user?.is_owner" class="mb-4 text-sm text-muted">
          {{ t('purchasing.requests.waiting_other') }}
        </p>
        <dl class="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.amount') }}</dt>
            <dd class="text-lg font-semibold tabular-nums">{{ amount(request.amount) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.requests.needed_by') }}</dt>
            <dd>{{ request.needed_by ? format.date(request.needed_by) : '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('purchasing.requests.requested_by') }}</dt>
            <dd>{{ request.requester?.name ?? '—' }} · {{ format.date(request.created_at) }}</dd>
          </div>
          <div v-if="request.decider">
            <dt class="text-xs text-muted">{{ t('purchasing.requests.decided_by') }}</dt>
            <dd>{{ request.decider.name }} · {{ format.date(request.decided_at) }}</dd>
          </div>
        </dl>
        <p v-if="request.reason" class="mt-4 text-sm whitespace-pre-line">{{ request.reason }}</p>
        <p v-if="request.decision_note" class="mt-3 rounded-lg bg-surface-muted px-3 py-2 text-sm">
          <span class="text-xs text-muted">{{ t('purchasing.requests.decision_note') }}:</span> {{ request.decision_note }}
        </p>
      </AppCard>
      <AppCard v-if="request.bills.length" :title="t('purchasing.requests.for_bills')" :padded="false">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.bill') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.invoice_no') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.due') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.total') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.requests.asked') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="b in request.bills" :key="b.bill_id">
              <td class="px-4 py-2.5">
                <RouterLink
                  :to="{ name: 'accounting.bill', params: { id: b.bill_id } }"
                  class="font-mono text-xs text-primary hover:underline"
                >
                  {{ b.bill?.code }}
                </RouterLink>
              </td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ b.bill?.number || '—' }}</td>
              <td class="px-4 py-2.5">{{ b.bill?.due_date ? format.date(b.bill.due_date) : '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(b.bill?.total) }}</td>
              <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ amount(b.amount) }}</td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </div>
</template>
