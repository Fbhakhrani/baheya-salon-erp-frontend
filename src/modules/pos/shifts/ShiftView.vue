<script setup lang="ts">
import { Check, Flag, Printer } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { shiftsApi, type CashShift } from './api'
import ShiftSummary from './ShiftSummary.vue'

/** One shift's report (the "Z report"): what was sold and how the cash added up. */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const shift = ref<CashShift | null>(null)

onMounted(async () => {
  shift.value = await shiftsApi.show(props.id)
})
const print = (): void => window.print()

// ---------- A supervisor's review: approve the closing, or flag it for follow-up ----------
const session = useSession()
const toast = useToast()
const note = ref('')
const reviewing = ref(false)
const reviewError = ref('')
const canReview = computed(
  () =>
    !!shift.value &&
    shift.value.status === 'closed' &&
    session.can('shifts.manage') &&
    (shift.value.cashier?.id !== session.user?.id || !!session.user?.is_owner),
)
async function review(decision: 'approve' | 'flag'): Promise<void> {
  if (!shift.value) return
  reviewing.value = true
  reviewError.value = ''
  try {
    shift.value = await shiftsApi.review(shift.value.id, decision, note.value.trim() || null)
    note.value = ''
    toast.success(t(decision === 'approve' ? 'shifts.approved_toast' : 'shifts.flagged_toast'))
  } catch (e) {
    const invalid = validationErrors(e)
    reviewError.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    reviewing.value = false
  }
}
const when = (iso: string | null): string =>
  iso ? `${format.date(iso)} ${new Date(iso).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' })}` : '—'
</script>

<template>
  <div>
    <PageHeader :title="shift?.code ?? t('shifts.title')" :subtitle="shift?.cashier?.name">
      <template #actions>
        <AppButton :to="{ name: 'shifts' }">{{ t('common.back') }}</AppButton>
        <AppButton variant="primary" :icon="Printer" @click="print">{{ t('pos.print') }}</AppButton>
      </template>
    </PageHeader>
    <div v-if="shift" class="mx-auto grid max-w-3xl gap-6 md:grid-cols-[1fr_16rem]">
      <AppCard>
        <ShiftSummary :shift="shift" />
      </AppCard>
      <AppCard>
        <dl class="grid gap-2 text-sm">
          <div>
            <dt class="text-xs text-ink-soft">{{ t('shifts.status') }}</dt>
            <dd>
              <AppBadge :tone="shift.status === 'open' ? 'info' : 'neutral'">{{ t(`shifts.statuses.${shift.status}`) }}</AppBadge>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-ink-soft">{{ t('bookings.branch') }}</dt>
            <dd>{{ shift.branch ? (locale === 'ar' && shift.branch.name_ar) || shift.branch.name_en : '' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-ink-soft">{{ t('shifts.opened_at') }}</dt>
            <dd>{{ when(shift.opened_at) }}</dd>
          </div>
          <div v-if="shift.closed_at">
            <dt class="text-xs text-ink-soft">{{ t('shifts.closed_at') }}</dt>
            <dd>{{ when(shift.closed_at) }} · {{ shift.closed_by?.name }}</dd>
          </div>
          <div v-if="shift.notes">
            <dt class="text-xs text-ink-soft">{{ t('shifts.notes') }}</dt>
            <dd class="whitespace-pre-line">{{ shift.notes }}</dd>
          </div>
        </dl>
        <div v-if="canReview" class="mt-4 grid gap-2 border-t border-line pt-3 print:hidden">
          <p class="text-xs font-medium text-ink-soft">{{ t('shifts.review_title') }}</p>
          <textarea
            v-model="note"
            rows="2"
            maxlength="500"
            class="w-full min-w-0 rounded-lg border border-line px-3 py-2 text-sm"
            :placeholder="t('shifts.review_note_hint')"
          />
          <p v-if="reviewError" class="text-xs text-danger" role="alert">{{ reviewError }}</p>
          <div class="flex flex-wrap gap-2">
            <AppButton size="sm" variant="primary" :icon="Check" :loading="reviewing" @click="review('approve')">{{
              t('shifts.approve')
            }}</AppButton>
            <AppButton size="sm" :icon="Flag" :disabled="reviewing" @click="review('flag')">{{ t('shifts.flag') }}</AppButton>
          </div>
        </div>
        <ul v-if="shift.movements?.length" class="mt-4 space-y-1 border-t border-line pt-3 text-xs text-ink-soft">
          <li v-for="m in shift.movements" :key="m.id" class="flex justify-between gap-3">
            <span :class="m.status === 'rejected' ? 'line-through' : ''"
              >{{ m.kind === 'in' ? t('shifts.cash_in') : t('shifts.cash_out') }} · {{ m.reason }}
              <AppBadge v-if="m.status !== 'approved'" :tone="m.status === 'pending' ? 'warning' : 'danger'">{{
                t(`shifts.movement_${m.status}`)
              }}</AppBadge></span
            >
            <span class="tabular-nums">{{ m.kind === 'out' ? '−' : '' }}{{ m.amount }}</span>
          </li>
        </ul>
      </AppCard>
    </div>
  </div>
</template>
