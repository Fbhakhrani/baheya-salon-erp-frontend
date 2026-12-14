<script setup lang="ts">
import { Printer } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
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
        <ul v-if="shift.movements?.length" class="mt-4 space-y-1 border-t border-line pt-3 text-xs text-ink-soft">
          <li v-for="m in shift.movements" :key="m.id" class="flex justify-between gap-3">
            <span>{{ m.kind === 'in' ? t('shifts.cash_in') : t('shifts.cash_out') }} · {{ m.reason }}</span>
            <span class="tabular-nums">{{ m.kind === 'out' ? '−' : '' }}{{ m.amount }}</span>
          </li>
        </ul>
      </AppCard>
    </div>
  </div>
</template>
