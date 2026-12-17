<script setup lang="ts">
import { Check, Undo2, X } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { refundsApi, type RefundRequest, type RefundRequestList } from '../refundsApi'

/**
 * Refund requests. Managers approve or reject what cashiers asked for; cashiers see their own
 * and pay approved ones back from their till.
 */
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const router = useRouter()
const session = useSession()
const { branches, load: loadBranches } = useBookingBranch()

const status = ref<'open' | 'pending' | 'approved' | 'completed' | 'rejected' | 'cancelled' | 'all'>('open')
const branchId = ref('')
const list = ref<RefundRequestList | null>(null)
const busy = ref<string | null>(null)
const rejecting = ref<RefundRequest | null>(null)
const rejectNote = ref('')

const isManager = computed(() => session.can('sales.refund'))
const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar) || en

async function load(): Promise<void> {
  list.value = await refundsApi.list({ status: status.value, branch_id: branchId.value || undefined })
}
watch([status, branchId], load)
onMounted(async () => {
  await loadBranches()
  await load()
})

async function act(id: string, fn: () => Promise<void>): Promise<void> {
  busy.value = id
  try {
    await fn()
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
  } finally {
    busy.value = null
  }
}
const approve = (r: RefundRequest) =>
  act(r.id, async () => {
    await refundsApi.decide(r.id, 'approve')
    toast.success(t('refunds.approved_toast'))
    await load()
  })
function openReject(r: RefundRequest): void {
  rejecting.value = r
  rejectNote.value = ''
}
const reject = () =>
  act(rejecting.value!.id, async () => {
    await refundsApi.decide(rejecting.value!.id, 'reject', rejectNote.value.trim())
    rejecting.value = null
    toast.success(t('refunds.rejected_toast'))
    await load()
  })
const payBack = (r: RefundRequest) =>
  act(r.id, async () => {
    const done = await refundsApi.complete(r.id)
    toast.success(t('pos.refunded_as', { code: done.credit_note.code }))
    await router.push({ name: 'invoice', params: { id: done.credit_note.id } })
  })
const cancel = (r: RefundRequest) =>
  act(r.id, async () => {
    await refundsApi.cancel(r.id)
    toast.success(t('refunds.cancelled_toast'))
    await load()
  })

const tone: Record<string, 'warning' | 'success' | 'danger' | 'neutral' | 'info'> = {
  pending: 'warning',
  approved: 'info',
  completed: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}
</script>

<template>
  <div>
    <PageHeader :title="t('refunds.title')" :subtitle="isManager ? t('refunds.subtitle_manager') : t('refunds.subtitle_cashier')">
      <template #actions>
        <AppButton :to="{ name: 'invoices' }">{{ t('pos.invoices') }}</AppButton>
      </template>
    </PageHeader>

    <AppCard class="mb-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="inline-flex flex-wrap rounded-lg border border-line p-0.5">
          <button
            v-for="s in ['open', 'pending', 'approved', 'completed', 'rejected', 'cancelled', 'all'] as const"
            :key="s"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm"
            :class="status === s ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted'"
            @click="status = s"
          >
            {{ t(`refunds.filters.${s}`) }}
            <span
              v-if="s === 'pending' && list?.counts.pending"
              class="rounded-full bg-warning px-1.5 text-xs leading-5 font-semibold text-white"
              >{{ list.counts.pending }}</span
            >
          </button>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-xs text-muted">{{
            Number(list?.limit ?? 0) > 0 ? t('refunds.limit_note', { limit: format.money(list?.limit ?? 0) }) : t('refunds.limit_none')
          }}</span>
          <select
            v-if="branches.length > 1"
            v-model="branchId"
            class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
            :aria-label="t('bookings.branch')"
          >
            <option value="">{{ t('custody.all_branches') }}</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
          </select>
        </div>
      </div>
    </AppCard>

    <AppCard :padded="false">
      <p v-if="list && !list.data.length" class="px-4 py-10 text-center text-sm text-muted">{{ t('refunds.none') }}</p>
      <ul v-else class="divide-y divide-line">
        <li v-for="r in list?.data ?? []" :key="r.id" class="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm">
          <div class="min-w-0">
            <p class="font-medium">
              <RouterLink :to="{ name: 'invoice', params: { id: r.invoice.id } }" class="hover:underline">{{ r.invoice.code }}</RouterLink>
              <span v-if="r.invoice.client" class="text-ink-soft"> · {{ local(r.invoice.client, r.invoice.client_ar) }}</span>
              <AppBadge :tone="tone[r.status]" class="ms-2">{{ t(`refunds.statuses.${r.status}`) }}</AppBadge>
            </p>
            <p class="text-xs text-muted">
              {{ r.code }} · “{{ r.reason }}” · {{ t(`pos.refund_options.${r.refund_to}`) }} ·
              {{ t(r.lines ? 'refunds.part' : 'refunds.whole', { total: format.money(r.invoice.total) }) }}
            </p>
            <p class="text-xs text-muted">
              {{ t('refunds.asked_by', { name: r.requested_by }) }} · {{ format.date(r.requested_at) }}
              <template v-if="branches.length > 1"> · {{ local(r.branch.name_en, r.branch.name_ar) }}</template>
              <template v-if="r.decided_by">
                ·
                {{
                  t(
                    r.status === 'rejected'
                      ? 'refunds.rejected_by'
                      : r.status === 'cancelled'
                        ? 'refunds.cancelled_by'
                        : 'refunds.approved_by',
                    {
                      name: r.decided_by,
                    },
                  )
                }}</template
              >
              <template v-if="r.decision_note"> — “{{ r.decision_note }}”</template>
            </p>
            <p v-if="r.credit_note" class="text-xs text-muted">
              {{ t('refunds.paid_by', { name: r.completed_by }) }} ·
              <RouterLink :to="{ name: 'invoice', params: { id: r.credit_note.id } }" class="hover:underline">{{
                r.credit_note.code
              }}</RouterLink>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold tabular-nums" dir="ltr">{{ format.money(r.amount) }}</span>
            <template v-if="r.can_decide">
              <AppButton size="sm" variant="primary" :icon="Check" :loading="busy === r.id" @click="approve(r)">{{
                t('refunds.approve')
              }}</AppButton>
              <AppButton size="sm" :icon="X" :disabled="busy === r.id" @click="openReject(r)">{{ t('refunds.reject') }}</AppButton>
            </template>
            <AppButton v-if="r.can_complete" size="sm" variant="danger" :icon="Undo2" :loading="busy === r.id" @click="payBack(r)">{{
              t('refunds.pay_back', { amount: format.money(r.amount) })
            }}</AppButton>
            <AppButton v-if="r.can_cancel" size="sm" variant="ghost" :disabled="busy === r.id" @click="cancel(r)">{{
              t('refunds.cancel')
            }}</AppButton>
          </div>
        </li>
      </ul>
    </AppCard>

    <AppDialog :open="!!rejecting" :title="t('refunds.reject_title')" size="md" @update:open="(v: boolean) => !v && (rejecting = null)">
      <label class="grid gap-1 text-sm">
        <span class="text-xs font-medium text-ink-soft">{{ t('refunds.reject_reason') }} *</span>
        <textarea v-model="rejectNote" rows="3" maxlength="500" class="rounded-lg border border-line px-3 py-2" />
      </label>
      <template #footer>
        <AppButton @click="rejecting = null">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="danger" :loading="!!busy" :disabled="!rejectNote.trim()" @click="reject">{{ t('refunds.reject') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
