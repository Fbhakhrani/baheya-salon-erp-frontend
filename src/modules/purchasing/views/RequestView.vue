<script setup lang="ts">
import { Banknote, CheckCircle2, XCircle } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type OpenRow, type RequestDetail } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { formErrors, money2, requestTone, useSuppliers } from '../shared'

/**
 * Asking for a supplier to be paid. A branch manager or the store asks; someone else with approval
 * rights approves or rejects; Accounts then pays it from the payment screen.
 */
const props = defineProps<{ id?: string }>()

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount } = useBooks()
const { suppliers, load: loadSuppliers } = useSuppliers()

const request = ref<RequestDetail | null>(null)
const loading = ref(!!props.id)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const bills = ref<OpenRow[]>([])
const form = reactive({ supplier_id: null as string | null, amount: '', needed_by: '', reason: '' })
const shares = ref<Record<string, string>>({})
const allocated = computed(() => Object.values(shares.value).reduce((s, v) => s + Number(v || 0), 0))
const mine = computed(() => request.value?.requested_by === session.user?.id)

onMounted(async () => {
  if (props.id) {
    try {
      request.value = await purchasingApi.request(props.id)
    } finally {
      loading.value = false
    }
    return
  }
  void loadSuppliers()
})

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
        .filter(([, v]) => Number(v) > 0)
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

async function decide(approve: boolean): Promise<void> {
  if (!request.value) return
  const note = approve ? '' : await ask.note(t('purchasing.requests.reject_reason'), { required: true })
  if (note === null) return
  saving.value = true
  try {
    request.value = await purchasingApi.decideRequest(request.value.id, approve, note || null)
    toast.success(t(approve ? 'purchasing.requests.approved' : 'purchasing.requests.rejected'))
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

async function cancel(): Promise<void> {
  if (!request.value || !(await ask.confirm(t('purchasing.requests.cancel_confirm')))) return
  saving.value = true
  try {
    request.value = await purchasingApi.cancelRequest(request.value.id)
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageLoader v-if="loading" />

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

  <form v-else novalidate @submit.prevent="submit">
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
          <AppSelect
            v-model="form.supplier_id"
            :label="t('purchasing.supplier')"
            :placeholder="t('purchasing.choose_supplier')"
            :options="suppliers.map((s) => ({ value: s.id, label: local(s.name_en, s.name_ar) }))"
            :error="errors.supplier_id"
            required
          />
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
