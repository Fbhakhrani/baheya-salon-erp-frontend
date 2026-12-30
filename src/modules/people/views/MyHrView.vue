<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Clock, FileText, MapPin, Plus, Printer } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { leaveApi, meApi } from '../api'
import DataTable from '../components/DataTable.vue'
import LeaveDialog from '../components/LeaveDialog.vue'
import LetterDialog from '../components/LetterDialog.vue'
import MyHomeExtras from '../components/MyHomeExtras.vue'
import MyHrExtras from '../components/MyHrExtras.vue'
import MyAssets from '@/modules/accounting/components/assets/MyAssets.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { AttendanceDay, LeaveBalances, LeaveRequest, Letter, Loan } from '../types'
import { errorMessage, thisMonth, usePeople, validationErrors } from '../util'

const { t, name, time, minutes, month: monthName, options } = usePeople()
const route = useRoute()
const router = useRouter()
const format = useFormat()
const toast = useToast()

type Profile = Awaited<ReturnType<typeof meApi.profile>>
const profile = ref<Profile | null>(null)
const missing = ref(false)
const tab = ref(String(route.query.tab ?? 'home'))
const today = ref<Awaited<ReturnType<typeof meApi.today>> | null>(null)
const clocking = ref(false)
const month = ref(thisMonth())
const days = ref<AttendanceDay[]>([])
const leave = ref<{ balances: LeaveBalances; requests: LeaveRequest[] } | null>(null)
const payslips = ref<Awaited<ReturnType<typeof meApi.payslips>>>([])
const loans = ref<Loan[]>([])
const letters = ref<Letter[]>([])
const team = ref<LeaveRequest[]>([])
const leaveOpen = ref(false)
const letterOpen = ref(false)
const loanOpen = ref(false)
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const loanForm = reactive({ type: 'advance', amount: 0, instalment: null as number | null, first_month: thisMonth(), reason: '' })

const tabs = computed(() =>
  [
    { key: 'home', show: true },
    { key: 'attendance', show: true },
    { key: 'leave', show: true },
    { key: 'payslips', show: true },
    { key: 'loans', show: true },
    { key: 'letters', show: true },
    { key: 'requests', show: true },
    { key: 'assets', show: true },
    { key: 'team', show: !!profile.value?.is_manager },
  ].filter((x) => x.show),
)

const punchedIn = computed(() => (today.value?.punches.length ?? 0) % 2 === 1)

async function loadTab(): Promise<void> {
  void router.replace({ query: { tab: tab.value } })
  switch (tab.value) {
    case 'home':
      today.value = await meApi.today()
      break
    case 'attendance':
      days.value = await meApi.days(month.value)
      break
    case 'leave':
      leave.value = await meApi.leave()
      break
    case 'payslips':
      payslips.value = await meApi.payslips()
      break
    case 'loans':
      loans.value = await meApi.loans()
      break
    case 'letters':
      letters.value = await meApi.letters()
      break
    case 'team':
      team.value = await meApi.team()
      break
  }
}

onMounted(async () => {
  try {
    profile.value = await meApi.profile()
    await loadTab()
  } catch {
    missing.value = true
  }
})
watch([tab, month], loadTab)

function position(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 10000 })
  })
}

async function clock(): Promise<void> {
  clocking.value = true
  try {
    const pos = await position()
    await meApi.punch(pos?.coords.latitude, pos?.coords.longitude)
    toast.success(punchedIn.value ? t('hr.clocked_out') : t('hr.clocked_in'))
    today.value = await meApi.today()
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    clocking.value = false
  }
}

async function cancelLeave(request: LeaveRequest): Promise<void> {
  try {
    await meApi.cancelLeave(request.id)
    await loadTab()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

async function decide(request: LeaveRequest, status: 'approved' | 'rejected'): Promise<void> {
  let note: string | undefined
  if (status === 'rejected') {
    const answer = await ask.note(t('hr.decision_note'))
    if (answer === null) return
    note = answer || undefined
  }
  try {
    await leaveApi.decide(request.id, status, note)
    await loadTab()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

async function requestLoan(): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    await meApi.requestLoan({ ...loanForm, instalment: loanForm.type === 'advance' ? null : loanForm.instalment })
    loanOpen.value = false
    toast.success(t('hr.loan_requested'))
    await loadTab()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

const dayColumns = computed<Column[]>(() => [
  { key: 'date', label: t('hr.date') },
  { key: 'status', label: t('common.status') },
  { key: 'first_in', label: t('hr.in_out') },
  { key: 'late_minutes', label: t('hr.late') },
  { key: 'overtime_minutes', label: t('hr.overtime'), class: 'hidden sm:table-cell' },
])
const requestColumns = computed<Column[]>(() => [
  { key: 'leave_type', label: t('hr.leave_type') },
  { key: 'starts_on', label: t('hr.dates') },
  { key: 'days', label: t('hr.days'), align: 'end' },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])
const slipColumns = computed<Column[]>(() => [
  { key: 'month', label: t('hr.month') },
  { key: 'gross', label: t('hr.gross'), align: 'end', class: 'hidden sm:table-cell' },
  { key: 'deductions', label: t('hr.deductions'), align: 'end', class: 'hidden sm:table-cell' },
  { key: 'net', label: t('hr.net'), align: 'end' },
])
const loanColumns = computed<Column[]>(() => [
  { key: 'type', label: t('hr.kind') },
  { key: 'amount', label: t('hr.amount'), align: 'end' },
  { key: 'outstanding', label: t('hr.outstanding'), align: 'end' },
  { key: 'status', label: t('common.status') },
])
const letterColumns = computed<Column[]>(() => [
  { key: 'type', label: t('hr.letter_type') },
  { key: 'addressed_to', label: t('hr.addressed_to'), class: 'hidden sm:table-cell' },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])
const teamColumns = computed<Column[]>(() => [
  { key: 'employee', label: t('hr.employee') },
  { key: 'leave_type', label: t('hr.leave_type') },
  { key: 'starts_on', label: t('hr.dates') },
  { key: 'actions', label: '', align: 'end' },
])
</script>

<template>
  <div>
    <PageLoader v-if="!profile && !missing" />
    <AppCard v-else-if="missing" class="mx-auto max-w-lg text-center">
      <p class="font-medium">{{ t('hr.me.not_linked') }}</p>
      <p class="mt-1 text-sm text-muted">{{ t('hr.me.not_linked_hint') }}</p>
    </AppCard>
    <template v-else-if="profile">
      <PageHeader :title="t('hr.me.title')" :subtitle="`${name(profile)} · ${profile.code}`" />
      <div v-tab-bar class="mb-5 tab-bar gap-1 tab-bar-line">
        <button
          v-for="item in tabs"
          :key="item.key"
          type="button"
          class="border-b-2 px-4 py-2.5 text-sm whitespace-nowrap"
          :class="tab === item.key ? 'border-primary font-medium text-ink' : 'border-transparent text-muted hover:text-ink'"
          :data-active="tab === item.key"
          @click="tab = item.key"
        >
          {{ t(`hr.me.tabs.${item.key}`) }}
        </button>
      </div>

      <div v-if="tab === 'home'" class="grid gap-5 lg:grid-cols-3">
        <AppCard :title="t('hr.me.today')">
          <div class="flex flex-col items-center py-4 text-center">
            <button
              type="button"
              class="grid size-36 place-items-center rounded-full text-white shadow-lg transition disabled:opacity-60"
              :class="punchedIn ? 'bg-danger' : 'bg-primary'"
              :disabled="clocking"
              @click="clock"
            >
              <span class="flex flex-col items-center gap-1">
                <Clock class="size-8" />
                <span class="text-base font-semibold">{{ punchedIn ? t('hr.clock_out') : t('hr.clock_in') }}</span>
              </span>
            </button>
            <p v-if="today?.branch?.latitude" class="mt-3 flex items-center gap-1 text-xs text-muted">
              <MapPin class="size-3.5" />{{ t('hr.me.location_needed', { branch: name(today.branch as never) }) }}
            </p>
            <ul class="mt-4 space-y-1 text-sm">
              <li v-for="(p, index) in today?.punches ?? []" :key="p.id" class="tabular-nums">
                {{ index % 2 === 0 ? t('hr.in') : t('hr.out') }} · <span dir="ltr">{{ time(p.punched_at) }}</span>
              </li>
            </ul>
          </div>
        </AppCard>
        <AppCard :title="t('hr.job')" class="lg:col-span-2">
          <dl class="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-xs text-muted">{{ t('hr.position') }}</dt>
              <dd>{{ name(profile.position as never) || '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('hr.branch') }}</dt>
              <dd>{{ name(profile.branch as never) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('hr.manager') }}</dt>
              <dd>{{ name(profile.manager as never) || '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('hr.hired_on') }}</dt>
              <dd>{{ format.date(profile.hired_on as string) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('hr.iban') }}</dt>
              <dd dir="ltr" class="text-start font-mono text-xs">{{ (profile.iban as string) || '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">{{ t('hr.id_number') }}</dt>
              <dd dir="ltr" class="text-start">{{ (profile.id_number as string) || '—' }}</dd>
            </div>
          </dl>
          <div v-if="profile.documents?.length" class="mt-5 border-t border-line pt-4">
            <p class="mb-2 text-sm font-medium">{{ t('hr.documents') }}</p>
            <ul class="space-y-1 text-sm">
              <li v-for="doc in profile.documents" :key="doc.id" class="flex justify-between">
                <span>{{ t(`hr.document_types.${doc.type}`) }}</span>
                <span :class="(doc.days_left ?? 999) <= 30 ? 'text-warning' : 'text-muted'">{{ format.date(doc.expires_on) }}</span>
              </li>
            </ul>
          </div>
        </AppCard>
        <MyHomeExtras />
      </div>

      <AppCard v-else-if="tab === 'attendance'" :padded="false">
        <div class="border-b border-line p-4"><AppInput v-model="month" type="month" class="w-44" :label="t('hr.month')" /></div>
        <DataTable :rows="days" :columns="dayColumns" :empty-text="t('hr.no_attendance')">
          <template #cell-date="{ row }">{{ format.date(row.date) }}</template>
          <template #cell-status="{ row }"><StatusBadge :status="row.status" prefix="hr.day_status" /></template>
          <template #cell-first_in="{ row }"
            ><span dir="ltr" class="tabular-nums">{{ time(row.first_in) }} – {{ time(row.last_out) }}</span></template
          >
          <template #cell-late_minutes="{ row }">{{ minutes(row.late_minutes) }}</template>
          <template #cell-overtime_minutes="{ row }">{{ minutes(row.overtime_minutes) }}</template>
        </DataTable>
      </AppCard>

      <div v-else-if="tab === 'leave'" class="grid gap-5 lg:grid-cols-3">
        <AppCard :title="t('hr.annual_leave')">
          <template v-if="leave">
            <p class="text-4xl font-semibold tabular-nums">
              {{ (leave.balances.annual.balance - leave.balances.annual.booked).toFixed(1) }}
            </p>
            <p class="text-sm text-muted">{{ t('hr.me.days_you_can_take') }}</p>
            <p class="mt-3 text-xs text-muted">
              {{
                t('hr.me.balance_explained', {
                  earned: leave.balances.annual.balance.toFixed(1),
                  booked: leave.balances.annual.booked,
                  n: leave.balances.annual.entitlement,
                })
              }}
            </p>
          </template>
        </AppCard>
        <AppCard class="lg:col-span-2" :title="t('hr.me.my_requests')" :padded="false">
          <template #actions
            ><AppButton size="sm" variant="primary" :icon="Plus" @click="leaveOpen = true">{{ t('hr.request_leave') }}</AppButton></template
          >
          <DataTable :rows="leave?.requests ?? []" :columns="requestColumns" :empty-text="t('hr.no_leave')">
            <template #cell-leave_type="{ row }">{{ name(row.leave_type) }}</template>
            <template #cell-starts_on="{ row }">{{ format.date(row.starts_on) }} → {{ format.date(row.ends_on) }}</template>
            <template #cell-days="{ row }">{{ Number(row.days) }}</template>
            <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
            <template #cell-actions="{ row }"
              ><AppButton v-if="row.status === 'pending'" size="sm" variant="ghost" @click="cancelLeave(row)">{{
                t('common.cancel')
              }}</AppButton></template
            >
          </DataTable>
        </AppCard>
      </div>

      <AppCard v-else-if="tab === 'payslips'" :padded="false">
        <DataTable
          :rows="payslips"
          :columns="slipColumns"
          :empty-text="t('hr.no_payslips')"
          clickable
          @row-click="(row) => router.push({ name: 'print.my-payslip', params: { id: row.id } })"
        >
          <template #cell-month="{ row }">{{ monthName(row.month) }}</template>
          <template #cell-gross="{ row }"
            ><span class="tabular-nums">{{ format.money(row.gross) }}</span></template
          >
          <template #cell-deductions="{ row }"
            ><span class="tabular-nums">{{ format.money(row.deductions) }}</span></template
          >
          <template #cell-net="{ row }"
            ><span class="font-semibold tabular-nums">{{ format.money(row.net) }}</span></template
          >
        </DataTable>
      </AppCard>

      <AppCard v-else-if="tab === 'loans'" :padded="false" :title="t('hr.me.loans')">
        <template #actions
          ><AppButton size="sm" variant="primary" :icon="Plus" @click="loanOpen = true">{{ t('hr.me.ask_loan') }}</AppButton></template
        >
        <DataTable :rows="loans" :columns="loanColumns" :empty-text="t('hr.no_loans')">
          <template #cell-type="{ row }">{{ t(`hr.loan_types.${row.type}`) }} · {{ monthName(row.first_month) }}</template>
          <template #cell-amount="{ row }"
            ><span class="tabular-nums">{{ format.money(row.amount) }}</span></template
          >
          <template #cell-outstanding="{ row }"
            ><span class="tabular-nums">{{ format.money(Number(row.amount) - Number(row.repayments_sum_amount ?? 0)) }}</span></template
          >
          <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
        </DataTable>
      </AppCard>

      <AppCard v-else-if="tab === 'letters'" :padded="false" :title="t('hr.me.letters')">
        <template #actions
          ><AppButton size="sm" variant="primary" :icon="FileText" @click="letterOpen = true">{{
            t('hr.request_letter')
          }}</AppButton></template
        >
        <DataTable :rows="letters" :columns="letterColumns" :empty-text="t('hr.no_letters')">
          <template #cell-type="{ row }">{{ t(`hr.letter_types.${row.type}`) }}</template>
          <template #cell-addressed_to="{ row }">{{ row.addressed_to || t('hr.to_whom') }}</template>
          <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
          <template #cell-actions="{ row }">
            <AppButton
              v-if="row.status === 'issued'"
              size="sm"
              variant="ghost"
              :icon="Printer"
              :to="{ name: 'print.my-letter', params: { id: row.id } }"
              >{{ t('hr.print') }}</AppButton
            >
          </template>
        </DataTable>
      </AppCard>

      <AppCard v-else-if="tab === 'team'" :padded="false" :title="t('hr.me.team_requests')">
        <DataTable :rows="team" :columns="teamColumns" :empty-text="t('hr.me.team_empty')">
          <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
          <template #cell-leave_type="{ row }">{{ name(row.leave_type) }} · {{ Number(row.days) }}</template>
          <template #cell-starts_on="{ row }">{{ format.date(row.starts_on) }} → {{ format.date(row.ends_on) }}</template>
          <template #cell-actions="{ row }">
            <span class="inline-flex gap-1">
              <AppButton size="sm" variant="primary" @click="decide(row, 'approved')">{{ t('hr.approve') }}</AppButton>
              <AppButton size="sm" variant="ghost" @click="decide(row, 'rejected')">{{ t('hr.reject') }}</AppButton>
            </span>
          </template>
        </DataTable>
      </AppCard>

      <MyHrExtras v-if="tab === 'requests'" :tab="tab" :non-saudi="profile.nationality !== 'SA'" />
      <MyAssets v-if="tab === 'assets'" />

      <LeaveDialog v-model:open="leaveOpen" self :types="leave?.balances.types" @saved="loadTab" />
      <LetterDialog v-model:open="letterOpen" self @saved="loadTab" />
      <AppDialog v-model:open="loanOpen" :title="t('hr.me.ask_loan')">
        <div class="grid gap-4 sm:grid-cols-2">
          <AppSelect v-model="loanForm.type" :label="t('hr.kind')" :options="options('hr.loan_types', ['advance', 'loan'])" />
          <AppInput v-model="loanForm.first_month" type="month" :label="t('hr.first_month')" :error="errors.first_month" />
          <AppInput v-model="loanForm.amount" type="number" min="1" :label="t('hr.amount')" :error="errors.amount" required />
          <AppInput
            v-if="loanForm.type === 'loan'"
            v-model="loanForm.instalment"
            type="number"
            min="1"
            :label="t('hr.instalment')"
            :hint="t('hr.instalment_hint')"
            :error="errors.instalment"
          />
          <AppInput v-model="loanForm.reason" class="sm:col-span-2" :label="t('hr.reason')" />
        </div>
        <template #footer>
          <AppButton @click="loanOpen = false">{{ t('common.cancel') }}</AppButton>
          <AppButton variant="primary" :loading="busy" @click="requestLoan">{{ t('hr.send_request') }}</AppButton>
        </template>
      </AppDialog>
    </template>
  </div>
</template>
