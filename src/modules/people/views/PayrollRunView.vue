<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { AlertTriangle, Download, FileSpreadsheet, RefreshCw } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { payrollApi } from '../api'
import DataTable from '../components/DataTable.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatTile from '../components/StatTile.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Payslip, PayrollRun } from '../types'
import { errorMessage, usePeople } from '../util'

const props = defineProps<{ id: string }>()
const { t, name, month } = usePeople()
const router = useRouter()
const format = useFormat()
const toast = useToast()
const session = useSession()

const run = ref<PayrollRun | null>(null)
const layouts = ref<{ id: string; name: string }[]>([])
const layoutId = ref<string | null>(null)
const busy = ref(false)
const onlyWarnings = ref(false)

const payslips = computed(() => (run.value?.payslips ?? []).filter((p) => !onlyWarnings.value || p.warnings?.length))
const warnings = computed(() => (run.value?.payslips ?? []).filter((p) => p.warnings?.length).length)
const columns = computed<Column[]>(() => [
  { key: 'employee', label: t('hr.employee') },
  { key: 'paid_days', label: t('hr.paid_days'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'gross', label: t('hr.gross'), align: 'end' },
  { key: 'gosi_employee', label: t('hr.gosi'), align: 'end', class: 'hidden lg:table-cell' },
  { key: 'deductions', label: t('hr.deductions'), align: 'end', class: 'hidden md:table-cell' },
  { key: 'net', label: t('hr.net'), align: 'end' },
  { key: 'method', label: t('hr.payment_method'), class: 'hidden lg:table-cell' },
])

async function load(): Promise<void> {
  run.value = await payrollApi.run(props.id)
}
onMounted(async () => {
  await load()
  const result = await payrollApi.layouts()
  layouts.value = result.data
  layoutId.value = result.data[0]?.id ?? null
})

async function action(kind: 'recalculate' | 'approve' | 'reopen' | 'pay'): Promise<void> {
  if (kind === 'approve' && !(await ask.confirm(t('hr.confirm_approve_payroll')))) return
  busy.value = true
  try {
    run.value = await payrollApi.action(props.id, kind)
    await load()
    toast.success(t(`hr.payroll_done.${kind}`))
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function remove(): Promise<void> {
  if (!(await ask.confirm(t('hr.confirm_delete_payroll')))) return
  await payrollApi.remove(props.id)
  await router.push({ name: 'people.payroll' })
}

const open = (slip: Payslip) => router.push({ name: 'print.payslip', params: { run: props.id, id: slip.id } })
</script>

<template>
  <div>
    <PageLoader v-if="!run" />
    <template v-else>
      <PageHeader
        :title="`${t('hr.payroll')} — ${month(run.month)}`"
        :subtitle="`${run.code} · ${name(run.branch) || t('hr.all_branches')} · ${t('hr.paid_on', { date: format.date(run.payment_date) })}`"
      >
        <template #actions>
          <StatusBadge :status="run.status" />
          <template v-if="run.status === 'draft'">
            <AppButton v-if="session.can('payroll.manage')" variant="ghost" @click="remove">{{ t('common.delete') }}</AppButton>
            <AppButton v-if="session.can('payroll.manage')" :icon="RefreshCw" :loading="busy" @click="action('recalculate')">{{
              t('hr.recalculate')
            }}</AppButton>
            <AppButton v-if="session.can('payroll.approve')" variant="primary" :loading="busy" @click="action('approve')">{{
              t('hr.approve')
            }}</AppButton>
          </template>
          <template v-else-if="run.status === 'approved' && session.can('payroll.approve')">
            <AppButton variant="ghost" :loading="busy" @click="action('reopen')">{{ t('hr.reopen') }}</AppButton>
            <AppButton variant="primary" :loading="busy" @click="action('pay')">{{ t('hr.mark_paid') }}</AppButton>
          </template>
        </template>
      </PageHeader>
      <PeopleTabs />

      <div class="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile :label="t('hr.employees_n')" :value="run.employees" />
        <StatTile :label="t('hr.gross')" :value="format.money(run.gross)" />
        <StatTile
          :label="t('hr.net')"
          :value="format.money(run.net)"
          :hint="t('hr.deductions_total', { amount: format.money(run.deductions) })"
        />
        <StatTile :label="t('hr.gosi_employer')" :value="format.money(run.gosi_employer)" />
      </div>

      <AppCard :padded="false">
        <div class="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <AppSelect
            v-model="layoutId"
            class="w-56"
            :label="t('hr.salary_file')"
            :options="layouts.map((l) => ({ value: l.id as string | null, label: l.name }))"
          />
          <AppButton
            :icon="Download"
            :disabled="run.status === 'draft'"
            :title="run.status === 'draft' ? t('hr.approve_first') : undefined"
            @click="payrollApi.file(id, layoutId ?? undefined)"
            >{{ t('hr.download_file') }}</AppButton
          >
          <AppButton variant="ghost" :icon="FileSpreadsheet" @click="payrollApi.register(id)">{{ t('hr.payroll_register') }}</AppButton>
          <button
            v-if="warnings"
            type="button"
            class="ms-auto inline-flex items-center gap-1.5 text-sm text-warning"
            @click="onlyWarnings = !onlyWarnings"
          >
            <AlertTriangle class="size-4" />{{ onlyWarnings ? t('hr.show_all') : t('hr.warnings_n', { n: warnings }) }}
          </button>
        </div>
        <DataTable :rows="payslips" :columns="columns" :empty-text="t('hr.no_payslips')" clickable @row-click="open">
          <template #cell-employee="{ row }">
            <span class="flex items-center gap-1.5 font-medium text-ink">
              {{ name(row.employee) }}
              <AlertTriangle v-if="row.warnings?.length" class="size-3.5 text-warning" :title="row.warnings.join('\n')" />
            </span>
            <span class="text-xs text-muted">{{ row.employee.code }} · {{ name(row.employee.position) }}</span>
            <ul v-if="onlyWarnings" class="mt-1 list-disc ps-4 text-xs text-warning">
              <li v-for="w in row.warnings" :key="w">{{ w }}</li>
            </ul>
          </template>
          <template #cell-paid_days="{ row }"
            ><span class="tabular-nums">{{ Number(row.paid_days) }}</span></template
          >
          <template #cell-gross="{ row }"
            ><span class="tabular-nums">{{ format.money(row.gross) }}</span></template
          >
          <template #cell-gosi_employee="{ row }"
            ><span class="tabular-nums">{{ format.money(row.gosi_employee) }}</span></template
          >
          <template #cell-deductions="{ row }"
            ><span class="tabular-nums text-danger">{{ format.money(row.deductions) }}</span></template
          >
          <template #cell-net="{ row }"
            ><span class="font-semibold tabular-nums">{{ format.money(row.net) }}</span></template
          >
          <template #cell-method="{ row }">{{ t(`hr.payment_methods.${row.employee.payment_method}`) }}</template>
        </DataTable>
      </AppCard>
    </template>
  </div>
</template>
