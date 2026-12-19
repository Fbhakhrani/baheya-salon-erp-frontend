<script setup lang="ts">
import ChatterButton from '@/modules/chatter/ChatterButton.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import RefundActions from '../refunds/RefundActions.vue'
import { refundsApi, type RefundRequestList } from '../refundsApi'
import type { Invoice } from '@/types/api'

/**
 * Refund requests. Managers approve or reject what cashiers asked for; cashiers see their own
 * and pay approved ones back from their till.
 */
const { t, locale } = useI18n()
const format = useFormat()
const router = useRouter()
const session = useSession()
const { branches, load: loadBranches } = useBookingBranch()

const route = ref<'' | 'branch' | 'accounts'>(session.can('sales.refund_accounts') && !session.can('sales.refund') ? 'accounts' : '')
const status = ref<'open' | 'pending' | 'approved' | 'completed' | 'rejected' | 'cancelled' | 'all'>('open')
const branchId = ref('')
const list = ref<RefundRequestList | null>(null)

const isManager = computed(() => session.can('sales.refund'))
const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar) || en

async function load(): Promise<void> {
  list.value = await refundsApi.list({ status: status.value, branch_id: branchId.value || undefined, route: route.value || undefined })
}
watch([status, branchId, route], load)
onMounted(async () => {
  await loadBranches()
  await load()
})

const onPaid = (note: Invoice) => router.push({ name: 'invoice', params: { id: note.id } })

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
    <PageHeader
      :title="t('refunds.title')"
      :subtitle="
        isManager
          ? t('refunds.subtitle_manager')
          : session.can('sales.refund_accounts')
            ? t('refunds.subtitle_accounts')
            : t('refunds.subtitle_cashier')
      "
    >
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
        <div class="flex flex-wrap items-center gap-3">
          <select v-model="route" class="h-10 rounded-lg border border-line bg-surface px-3 text-sm" :aria-label="t('refunds.route')">
            <option value="">{{ t('refunds.routes.all') }}</option>
            <option value="branch">{{ t('refunds.routes.branch') }}</option>
            <option value="accounts">{{ t('refunds.routes.accounts') }}</option>
          </select>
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
              <ChatterButton :id="r.id" type="refund_request" :title="r.code" class="ms-1 inline-grid align-middle" />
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
            <p class="mt-0.5 text-xs text-muted">
              <AppBadge :tone="r.route === 'accounts' ? 'info' : 'neutral'" class="me-1">{{ t(`refunds.routes.${r.route}`) }}</AppBadge>
              <template v-for="(p, n) in r.parts ?? []" :key="p.method"
                >{{ n ? ' · ' : '' }}{{ t(`pos.methods.${p.method}`) }} {{ format.money(p.amount) }}</template
              >
              <template v-if="r.no_cash"> · {{ t('refunds.no_cash_note') }}</template>
            </p>
            <p v-if="r.iban && session.can('sales.refund_accounts')" class="text-xs text-muted" dir="auto">
              {{ r.account_holder }} · {{ r.bank_name }} · <span dir="ltr" class="font-mono">{{ r.iban }}</span>
            </p>
            <p v-if="r.payouts?.length" class="text-xs text-muted">
              <template v-for="(p, n) in r.payouts" :key="n"
                >{{ n ? ' · ' : '' }}{{ t(`pos.methods.${p.method}`) }} {{ format.money(p.amount)
                }}<template v-if="p.reference"> ({{ p.reference }})</template></template
              >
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
            <RefundActions :request="r" @changed="load" @paid="onPaid" />
          </div>
        </li>
      </ul>
    </AppCard>
  </div>
</template>
