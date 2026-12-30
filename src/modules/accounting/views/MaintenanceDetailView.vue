<script setup lang="ts">
import { Ban, CheckCircle2, ClipboardCheck, ReceiptText, XCircle } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { accountingApi, type MaintenanceDetail } from '../api'
import MaintenanceActionDialog from '../components/maintenance/MaintenanceActionDialog.vue'
import { maintenanceTone, type MaintenanceAction } from '../components/maintenance/maintenance'
import { useBooks } from '../shared'

/** One maintenance job: the problem, who decided and does it, what was done, and its bills. */
const props = defineProps<{ id: string }>()
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const { local, amount } = useBooks()

const job = ref<MaintenanceDetail | null>(null)
const action = ref<MaintenanceAction>('approve')
const acting = ref(false)

async function load(): Promise<void> {
  try {
    job.value = await accountingApi.maintenanceJob(props.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
onMounted(load)

function start(next: MaintenanceAction): void {
  action.value = next
  acting.value = true
}

async function cancel(): Promise<void> {
  if (!job.value || !(await ask.confirm(t('maintenance.cancel_confirm', { code: job.value.code })))) return
  try {
    await accountingApi.cancelMaintenance(job.value.id)
    await load()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <PageLoader v-if="!job" />
  <div v-else>
    <PageHeader :title="`${job.code} · ${local(job.asset.name_en, job.asset.name_ar)}`" :subtitle="t(`maintenance.kind.${job.kind}`)">
      <template #actions>
        <span v-if="job.status === 'reported' && job.can_approve && !job.can_approve_report" class="self-center text-xs text-muted">{{
          t('maintenance.own_report')
        }}</span>
        <template v-if="job.can_approve">
          <AppButton
            v-if="job.status === 'reported' && job.can_approve_report"
            variant="primary"
            :icon="CheckCircle2"
            @click="start('approve')"
            >{{ t('maintenance.actions.approve') }}</AppButton
          >
          <AppButton v-if="job.status === 'reported'" :icon="XCircle" @click="start('reject')">{{
            t('maintenance.actions.reject')
          }}</AppButton>
          <AppButton v-if="job.status === 'approved'" variant="primary" :icon="ClipboardCheck" @click="start('complete')">{{
            t('maintenance.actions.complete')
          }}</AppButton>
          <AppButton v-if="job.status === 'completed'" :icon="ReceiptText" @click="start('bill')">{{
            t('maintenance.actions.bill')
          }}</AppButton>
        </template>
        <AppButton v-if="job.can_cancel" variant="ghost" :icon="Ban" @click="cancel">{{ t('maintenance.cancel') }}</AppButton>
      </template>
    </PageHeader>

    <div class="grid gap-5 lg:grid-cols-3">
      <AppCard :title="t('maintenance.details')" class="lg:col-span-2">
        <dl class="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-xs text-muted">{{ t('assets.requests.state') }}</dt>
            <dd class="flex flex-wrap gap-1">
              <AppBadge :tone="maintenanceTone[job.status]">{{ t(`maintenance.status.${job.status}`) }}</AppBadge>
              <AppBadge v-if="job.urgency === 'urgent'" tone="danger">{{ t('maintenance.urgency.urgent') }}</AppBadge>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('maintenance.reported_on') }}</dt>
            <dd>
              <bdi>{{ format.date(job.reported_on) }}</bdi><template v-if="job.reported_by">
                · <bdi>{{ job.reported_by }}</bdi></template
              >
            </dd>
          </div>
          <div class="sm:col-span-2">
            <dt class="text-xs text-muted">{{ t('maintenance.problem') }}</dt>
            <dd class="whitespace-pre-line">{{ job.problem }}</dd>
          </div>
          <div v-if="job.plan">
            <dt class="text-xs text-muted">{{ t('maintenance.plans.plan') }}</dt>
            <dd>{{ t('maintenance.plans.every', { title: job.plan.title, n: job.plan.every_months }, job.plan.every_months) }}</dd>
          </div>
          <div v-if="job.decided_by || job.decision_note">
            <dt class="text-xs text-muted">{{ t('maintenance.decided') }}</dt>
            <dd>
              <bdi>{{ job.decided_by ?? '' }}</bdi><template v-if="job.decided_at">
                · <bdi>{{ format.date(job.decided_at) }}</bdi></template
              >
              <span v-if="job.decision_note" class="block text-muted">{{ job.decision_note }}</span>
            </dd>
          </div>
          <div v-if="job.handler">
            <dt class="text-xs text-muted">{{ t('maintenance.who') }}</dt>
            <dd>
              {{
                job.handler === 'supplier' && job.supplier
                  ? local(job.supplier.name_en, job.supplier.name_ar)
                  : (job.technician ?? t(`maintenance.handler.${job.handler}`))
              }}
            </dd>
          </div>
          <div v-if="job.expected_on && job.status === 'approved'">
            <dt class="text-xs text-muted">{{ t('maintenance.expected_on') }}</dt>
            <dd>{{ format.date(job.expected_on) }}</dd>
          </div>
          <template v-if="job.status === 'completed'">
            <div>
              <dt class="text-xs text-muted">{{ t('maintenance.completed_on') }}</dt>
              <dd>{{ format.date(job.completed_on ?? '') }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('maintenance.treatment.label') }}</dt>
              <dd>
                {{ job.treatment ? t(`maintenance.treatment.${job.treatment}`) : '' }}
                <span v-if="job.treatment === 'capitalise' && job.life_added_months" class="block text-muted">{{
                  t('maintenance.life_added_n', { n: job.life_added_months }, job.life_added_months)
                }}</span>
              </dd>
            </div>
            <div class="sm:col-span-2">
              <dt class="text-xs text-muted">{{ t('maintenance.work_done') }}</dt>
              <dd class="whitespace-pre-line">{{ job.work_done }}</dd>
            </div>
          </template>
        </dl>
      </AppCard>

      <AppCard :title="t('assets.asset')">
        <dl class="grid gap-3 text-sm">
          <div>
            <dt class="text-xs text-muted">{{ t('assets.asset') }}</dt>
            <dd>
              <RouterLink
                v-if="job.can_see_asset"
                :to="{ name: 'accounting.assets.show', params: { id: job.asset.id } }"
                class="font-medium text-primary hover:underline"
                >{{ job.asset.code }} · {{ local(job.asset.name_en, job.asset.name_ar) }}</RouterLink
              >
              <span v-else class="font-medium">{{ job.asset.code }} · {{ local(job.asset.name_en, job.asset.name_ar) }}</span>
            </dd>
          </div>
          <div v-if="job.asset.category">
            <dt class="text-xs text-muted">{{ t('assets.category') }}</dt>
            <dd>{{ local(job.asset.category.name_en, job.asset.category.name_ar) }}</dd>
          </div>
          <div v-if="job.asset.serial_number">
            <dt class="text-xs text-muted">{{ t('assets.serial_number') }}</dt>
            <dd>
              <bdi dir="ltr">{{ job.asset.serial_number }}</bdi>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('accounting.branch') }}</dt>
            <dd>{{ job.asset.branch ? local(job.asset.branch.name_en, job.asset.branch.name_ar) : '—' }}</dd>
          </div>
          <div v-if="job.asset.employee">
            <dt class="text-xs text-muted">{{ t('assets.holder') }}</dt>
            <dd>{{ local(job.asset.employee.name_en, job.asset.employee.name_ar) }}</dd>
          </div>
        </dl>
      </AppCard>
    </div>

    <AppCard :title="t('maintenance.bills')" :padded="false" class="mt-5">
      <table class="w-full text-sm">
        <thead class="border-b border-line text-xs text-ink-soft">
          <tr>
            <th class="px-4 py-3 text-start font-medium">{{ t('maintenance.bill_date') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('maintenance.bill') }}</th>
            <th class="px-4 py-3 text-end font-medium">{{ t('assets.cost_hint') }}</th>
            <th class="px-4 py-3 text-end font-medium">{{ t('maintenance.total') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.state') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in job.bills" :key="b.id" class="border-b border-line">
            <td class="px-4 py-2.5">{{ format.date(b.bill_date) }}</td>
            <td class="px-4 py-2.5">
              <RouterLink
                v-if="job.can_see_asset"
                :to="{ name: 'accounting.bill', params: { id: b.id } }"
                class="font-mono text-xs text-primary hover:underline"
                >{{ b.code }}</RouterLink
              >
              <span v-else class="font-mono text-xs">{{ b.code }}</span>
              <bdi v-if="b.number" dir="ltr" class="ms-2 inline-block text-xs text-muted">{{ b.number }}</bdi>
            </td>
            <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(b.subtotal) }}</td>
            <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(b.total) }}</td>
            <td class="px-4 py-2.5">
              <AppBadge :tone="b.status === 'posted' ? (Number(b.paid) >= Number(b.total) ? 'success' : 'warning') : 'neutral'">{{
                b.status === 'posted'
                  ? Number(b.paid) >= Number(b.total)
                    ? t('maintenance.bill_paid')
                    : t('maintenance.bill_unpaid')
                  : t(`maintenance.bill_status.${b.status}`)
              }}</AppBadge>
            </td>
          </tr>
          <tr v-if="!job.bills.length">
            <td colspan="5" class="px-4 py-8 text-center text-ink-soft">
              {{ job.status === 'completed' ? t('maintenance.no_bills') : t('maintenance.no_bills_yet') }}
            </td>
          </tr>
        </tbody>
        <tfoot v-if="job.bills.length">
          <tr class="font-semibold">
            <td colspan="2" class="px-4 py-2.5">{{ t('maintenance.cost') }}</td>
            <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(job.cost) }}</td>
            <td colspan="2" />
          </tr>
        </tfoot>
      </table>
    </AppCard>

    <MaintenanceActionDialog v-model:open="acting" :job="job" :action="action" @done="load" />
  </div>
</template>
