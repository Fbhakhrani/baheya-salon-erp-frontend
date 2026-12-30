<script setup lang="ts">
import { unitName } from '@/modules/inventory/format'
import { PackagePlus, Printer } from 'lucide-vue-next'
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import CustodySettleDialog from './CustodySettleDialog.vue'
import InternalIssueDialog from './InternalIssueDialog.vue'
import { custodyApi, type CustodyItem, type EmployeeCustody } from '../custodyApi'

/** An employee's custody on her profile: what she holds, what was settled, and the receipt to sign. */
const props = defineProps<{ employeeId: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const session = useSession()
const custody = ref<EmployeeCustody | null>(null)
const settleItem = ref<CustodyItem | null>(null)
const settleOpen = ref(false)
const issueOpen = ref(false)

function settle(row: CustodyItem): void {
  settleItem.value = row
  settleOpen.value = true
}
async function load(): Promise<void> {
  custody.value = await custodyApi.employee(props.employeeId)
}
onMounted(load)
watch(() => props.employeeId, load)

const local = (n: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && n.name_ar) || n.name_en
const qty = (v: string) => format.number(Number(v))
const outcomeTone = { returned: 'success', written_off: 'neutral', charged: 'warning' } as const
const statusTone = { pending: 'warning', approved: 'success', rejected: 'danger', done: 'neutral' } as const
</script>

<template>
  <div v-if="custody" class="grid gap-5 [&>*]:min-w-0">
    <AppCard :title="t('custody.holding')" :padded="false">
      <template #actions>
        <div class="flex flex-wrap gap-2">
          <AppButton v-if="session.can('inventory.issue')" size="sm" :icon="PackagePlus" @click="issueOpen = true">{{
            t('custody.issue')
          }}</AppButton>
          <AppButton size="sm" :icon="Printer" :to="{ name: 'print.custody', params: { id: employeeId } }">{{
            t('custody.print_receipt')
          }}</AppButton>
        </div>
      </template>
      <p v-if="!custody.held.length" class="p-5 text-sm text-muted">{{ t('custody.holds_no_items') }}</p>
      <ul v-else class="divide-y divide-line">
        <li v-for="row in custody.held" :key="row.id" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
          <div>
            <p class="font-medium">{{ local(row.product) }} × {{ qty(row.held) }} {{ unitName(row.product.unit, t) }}</p>
            <p class="text-xs text-muted">{{ row.issue_code }} · {{ format.date(row.issued_at) }} · {{ local(row.branch) }}</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="tabular-nums" dir="ltr">{{ format.money(row.value_held) }}</span>
            <AppBadge v-if="row.pending_charges" tone="warning">{{ t('custody.charge_pending') }}</AppBadge>
            <AppButton v-if="session.can('inventory.custody')" size="sm" @click="settle(row)">{{ t('custody.settle') }}</AppButton>
          </div>
        </li>
        <li class="flex justify-between px-5 py-3 text-sm font-semibold">
          <span>{{ t('custody.totals.value_held') }}</span>
          <span class="tabular-nums" dir="ltr">{{ format.money(custody.value_held) }}</span>
        </li>
      </ul>
    </AppCard>

    <AppCard :title="t('custody.assets.title')" :padded="false">
      <p v-if="!custody.assets.length" class="p-5 text-sm text-muted">{{ t('custody.assets.none') }}</p>
      <ul v-else class="divide-y divide-line">
        <li v-for="a in custody.assets" :key="a.id" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
          <div>
            <p class="font-medium">{{ local(a) }}</p>
            <p class="text-xs text-muted">
              <span dir="ltr">{{ a.code }}</span><template v-if="a.serial_number">
                · {{ t('assets.serial_number') }} <span dir="ltr">{{ a.serial_number }}</span></template
              ><template v-if="a.since"> · {{ t('custody.assets.since', { date: format.date(a.since) }) }}</template>
            </p>
          </div>
          <RouterLink
            v-if="session.can('accounting.view')"
            :to="{ name: 'accounting.assets.show', params: { id: a.id } }"
            class="text-xs text-primary hover:underline"
            >{{ t('assets.view') }}</RouterLink
          >
        </li>
      </ul>
      <p class="px-5 pb-4 text-xs text-muted">{{ t('custody.assets.hint') }}</p>
    </AppCard>

    <AppCard v-if="custody.maintenance.length" :title="t('custody.maintenance.title')" :padded="false">
      <ul class="divide-y divide-line">
        <li v-for="job in custody.maintenance" :key="job.id" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
          <div class="min-w-0">
            <p class="font-medium">
              {{ locale === 'ar' && job.asset_ar ? job.asset_ar : job.asset_en }}
              <bdi dir="ltr" class="text-xs text-muted">{{ job.asset_code }}</bdi>
            </p>
            <p class="line-clamp-1 text-xs text-muted">
              <bdi dir="ltr">{{ job.code }}</bdi> · <bdi>{{ format.date(job.completed_on ?? job.reported_on) }}</bdi> · {{ job.problem }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <AppBadge :tone="job.role === 'technician' ? 'info' : 'neutral'">{{ t(`custody.maintenance.${job.role}`) }}</AppBadge>
            <AppBadge>{{ t(`maintenance.status.${job.status}`) }}</AppBadge>
          </div>
        </li>
      </ul>
    </AppCard>

    <AppCard v-if="custody.history.length" :title="t('custody.history')" :padded="false">
      <ul class="divide-y divide-line">
        <li v-for="s in custody.history" :key="s.id" class="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
          <div>
            <p>
              {{ local(s.item.product) }} × {{ qty(s.quantity) }}
              <AppBadge :tone="outcomeTone[s.outcome]" class="ms-1">{{ t(`custody.outcomes.${s.outcome}`) }}</AppBadge>
              <AppBadge v-if="s.status !== 'done'" :tone="statusTone[s.status]" class="ms-1">{{
                t(`custody.charge_statuses.${s.status}`)
              }}</AppBadge>
            </p>
            <p class="text-xs text-muted">
              {{ t(`custody.conditions.${s.condition}`) }}<template v-if="s.notes"> · {{ s.notes }}</template> · {{ s.code }} ·
              {{ format.date(s.settled_at) }} · {{ s.settled_by }}
            </p>
            <p v-if="s.deductions?.length" class="mt-1 flex flex-wrap gap-1.5 text-xs">
              <span
                v-for="d in s.deductions"
                :key="d.month"
                class="rounded px-1.5 py-0.5"
                :class="d.paid ? 'bg-success-soft text-success' : 'bg-surface-muted text-ink-soft'"
                >{{ d.month.slice(0, 7) }} · {{ format.money(d.amount) }}{{ d.paid ? ' ✓' : '' }}</span
              >
            </p>
          </div>
          <span class="tabular-nums" dir="ltr">{{
            format.money(s.outcome === 'charged' && s.charge_amount ? s.charge_amount : s.value)
          }}</span>
        </li>
      </ul>
    </AppCard>

    <CustodySettleDialog v-model:open="settleOpen" :item="settleItem" :loss-handling="custody.loss_handling" @settled="load" />
    <InternalIssueDialog v-model:open="issueOpen" :for-employee="employeeId" @issued="load" />
  </div>
</template>
