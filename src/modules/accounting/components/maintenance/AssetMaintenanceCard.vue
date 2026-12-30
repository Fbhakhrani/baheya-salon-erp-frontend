<script setup lang="ts">
import { CalendarPlus, Pencil, Trash2, Wrench } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { accountingApi, type FixedAssetDetail, type ServicePlan } from '../../api'
import { useBooks } from '../../shared'
import { maintenanceTone } from './maintenance'
import ReportProblemDialog from './ReportProblemDialog.vue'
import ServicePlanDialog from './ServicePlanDialog.vue'

/** An asset's maintenance: the jobs on it (reported, being done, done) and its regular servicing. */
const props = defineProps<{ asset: FixedAssetDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const { amount } = useBooks()
/** The job pages are for those who look after maintenance. */
const opensJobs = useSession().canAny(['assets.maintenance', 'assets.maintenance_approve'])

const reporting = ref(false)
const planOpen = ref(false)
const editing = ref<ServicePlan | null>(null)
const openRepair = computed(() =>
  props.asset.maintenance_jobs.find((j) => j.kind === 'repair' && (j.status === 'reported' || j.status === 'approved')),
)
const canReport = computed(() => props.asset.can_report && !openRepair.value)

function editPlan(plan: ServicePlan | null): void {
  editing.value = plan
  planOpen.value = true
}

async function removePlan(plan: ServicePlan): Promise<void> {
  if (!(await ask.confirm(t('maintenance.plans.remove_confirm', { title: plan.title })))) return
  try {
    await accountingApi.removeServicePlan(plan.id)
    emit('changed')
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-3">
    <AppCard :title="t('nav.maintenance')" :padded="false" class="lg:col-span-2">
      <template v-if="canReport" #actions>
        <AppButton size="sm" :icon="Wrench" @click="reporting = true">{{ t('maintenance.report') }}</AppButton>
      </template>
      <table class="w-full text-sm">
        <thead class="border-b border-line text-xs text-ink-soft">
          <tr>
            <th class="px-4 py-3 text-start font-medium">{{ t('maintenance.job') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('maintenance.problem') }}</th>
            <th class="px-4 py-3 text-end font-medium">{{ t('maintenance.cost') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.state') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="job in asset.maintenance_jobs" :key="job.id" class="border-b border-line">
            <td class="px-4 py-2.5">
              <RouterLink
                v-if="opensJobs"
                :to="{ name: 'maintenance.show', params: { id: job.id } }"
                class="font-mono text-xs text-primary hover:underline"
                >{{ job.code }}</RouterLink
              >
              <span v-else class="font-mono text-xs">{{ job.code }}</span>
              <span class="block text-xs text-muted">{{ format.date(job.completed_on ?? job.reported_on) }}</span>
            </td>
            <td class="max-w-sm px-4 py-2.5">
              <span class="line-clamp-2">{{ job.problem }}</span>
              <span class="mt-1 flex flex-wrap gap-1">
                <AppBadge v-if="job.kind === 'service'" tone="info">{{ t('maintenance.kind.service') }}</AppBadge>
                <AppBadge v-if="job.treatment === 'capitalise'" tone="brand">{{ t('maintenance.treatment.capitalise') }}</AppBadge>
              </span>
            </td>
            <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ Number(job.cost) ? amount(job.cost) : '' }}</td>
            <td class="px-4 py-2.5">
              <AppBadge :tone="maintenanceTone[job.status]">{{ t(`maintenance.status.${job.status}`) }}</AppBadge>
            </td>
          </tr>
          <tr v-if="!asset.maintenance_jobs.length">
            <td colspan="4" class="px-4 py-8 text-center text-ink-soft">{{ t('maintenance.none_on_asset') }}</td>
          </tr>
        </tbody>
      </table>
    </AppCard>

    <AppCard :title="t('maintenance.plans.title_card')" :padded="false">
      <template v-if="asset.can_approve && asset.status === 'active'" #actions>
        <AppButton size="sm" :icon="CalendarPlus" @click="editPlan(null)">{{ t('maintenance.plans.add') }}</AppButton>
      </template>
      <ul class="divide-y divide-line text-sm">
        <li
          v-for="plan in asset.service_plans"
          :key="plan.id"
          class="flex items-start justify-between gap-3 px-5 py-3"
          :class="plan.is_active ? '' : 'text-muted'"
        >
          <div>
            <span class="block font-medium">{{ plan.title }}</span>
            <span class="block text-xs text-muted">{{
              t('maintenance.plans.summary', { n: plan.every_months, date: format.date(plan.next_due_on) }, plan.every_months)
            }}</span>
            <AppBadge v-if="!plan.is_active" tone="neutral">{{ t('maintenance.plans.paused') }}</AppBadge>
          </div>
          <span v-if="asset.can_approve" class="flex shrink-0 gap-1">
            <button
              type="button"
              class="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-ink"
              :title="t('common.edit')"
              @click="editPlan(plan)"
            >
              <Pencil class="size-4" />
            </button>
            <button
              type="button"
              class="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-danger"
              :title="t('common.delete')"
              @click="removePlan(plan)"
            >
              <Trash2 class="size-4" />
            </button>
          </span>
        </li>
        <li v-if="!asset.service_plans.length" class="px-5 py-8 text-center text-ink-soft">{{ t('maintenance.plans.none') }}</li>
      </ul>
    </AppCard>

    <ReportProblemDialog v-model:open="reporting" :asset="asset" @reported="emit('changed')" />
    <ServicePlanDialog v-model:open="planOpen" :asset-id="asset.id" :plan="editing" @saved="emit('changed')" />
  </div>
</template>
