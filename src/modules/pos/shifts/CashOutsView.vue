<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { useSort } from '@/composables/useSort'
import { Check, X } from 'lucide-vue-next'
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { shiftsApi, type CashOutRequest } from './api'

/** Cash cashiers want to take out of their tills, for a branch manager or the Accounts team to decide. */
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const status = ref<'pending' | 'approved' | 'rejected' | ''>('pending')
const rows = ref<CashOutRequest[]>([])
/** The table's order, by a column heading. */
const { sort, sorted: shown } = useSort(rows, { till: (r) => r.shift?.code })
const loading = ref(false)
const busy = ref<string | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    rows.value = (await shiftsApi.cashOuts({ status: status.value || undefined })).data
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(status, load)

async function decide(row: CashOutRequest, approve: boolean): Promise<void> {
  let note: string | null = null
  if (!approve) {
    note = await ask.note(t('shifts.reject_note'))
    if (note === null) return
  } else if (
    !(await ask.confirm(t('shifts.approve_confirm', { amount: format.money(row.amount), name: row.cashier ?? '' }), { danger: false }))
  ) {
    return
  }
  busy.value = row.id
  try {
    await shiftsApi.decideCashOut(row.id, approve, note || null)
    toast.success(approve ? t('shifts.approved_toast') : t('shifts.rejected_toast'))
    await load()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    busy.value = null
  }
}

const branch = (row: CashOutRequest): string => (locale.value === 'ar' && row.shift.branch.name_ar) || row.shift.branch.name_en
</script>

<template>
  <div>
    <PageHeader :title="t('shifts.cash_outs')" :subtitle="t('shifts.cash_outs_hint')">
      <template #actions>
        <select v-model="status" class="h-9 rounded-lg border border-line bg-surface px-3 text-sm">
          <option value="pending">{{ t('shifts.movement_pending') }}</option>
          <option value="approved">{{ t('shifts.movement_approved') }}</option>
          <option value="rejected">{{ t('shifts.movement_rejected') }}</option>
          <option value="">{{ t('common.all') }}</option>
        </select>
      </template>
    </PageHeader>

    <section class="overflow-x-auto rounded-(--radius-card) bg-surface shadow-(--shadow-card)">
      <table class="w-full text-sm">
        <thead class="border-b border-line text-start text-xs text-muted">
          <tr>
            <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="created_at" :label="t('shifts.when')" /></th>
            <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="cashier" :label="t('shifts.cashier')" /></th>
            <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="till" :label="t('shifts.till')" /></th>
            <th class="px-4 py-3 text-start font-medium"><SortButton v-model:sort="sort" by="reason" :label="t('shifts.reason')" /></th>
            <th class="px-4 py-3 text-end font-medium"><SortButton v-model:sort="sort" by="amount" :label="t('shifts.amount')" /></th>
            <th class="px-4 py-3 text-start font-medium" />
          </tr>
        </thead>
        <tbody>
          <tr v-if="!loading && !rows.length">
            <td colspan="6" class="px-4 py-10 text-center text-muted">{{ t('shifts.none_pending') }}</td>
          </tr>
          <tr v-for="row in shown" :key="row.id" class="border-b border-line last:border-0">
            <td class="px-4 py-3 whitespace-nowrap">{{ row.created_at ? format.relative(row.created_at) : '' }}</td>
            <td class="px-4 py-3">{{ row.cashier }}</td>
            <td class="px-4 py-3">
              <RouterLink :to="{ name: 'shift', params: { id: row.shift.id } }" class="font-mono text-xs text-primary hover:underline">{{
                row.shift.code
              }}</RouterLink>
              <span class="block text-xs text-muted">{{ branch(row) }}</span>
            </td>
            <td class="px-4 py-3">
              {{ row.reason }}
              <span v-if="row.decision_note" class="block text-xs text-muted">{{ row.decision_note }}</span>
            </td>
            <td class="px-4 py-3 text-end font-medium tabular-nums">{{ format.money(row.amount) }}</td>
            <td class="px-4 py-3 text-end whitespace-nowrap">
              <template v-if="row.status === 'pending'">
                <AppButton size="sm" variant="primary" :icon="Check" :loading="busy === row.id" @click="decide(row, true)">{{
                  t('shifts.approve')
                }}</AppButton>
                <AppButton size="sm" variant="ghost" :icon="X" class="ms-1" :disabled="busy === row.id" @click="decide(row, false)">{{
                  t('shifts.reject')
                }}</AppButton>
              </template>
              <template v-else>
                <AppBadge :tone="row.status === 'approved' ? 'success' : 'danger'">{{ t(`shifts.movement_${row.status}`) }}</AppBadge>
                <span v-if="row.decided_by" class="block text-xs text-muted">{{ row.decided_by }}</span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
