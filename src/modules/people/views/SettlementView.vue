<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { Printer } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { hrApi, lifecycleApi } from '../api'
import ChecklistPanel from '../components/ChecklistPanel.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import SettlementFigures from '../components/SettlementFigures.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Clearance, Settlement } from '../types'
import { errorMessage, usePeople } from '../util'

const props = defineProps<{ id: string }>()
const { t, name, day, locale } = usePeople()
const router = useRouter()
const toast = useToast()
const settlement = ref<Settlement | null>(null)
const busy = ref(false)
const edit = reactive({
  last_day: '',
  leave_days: null as number | null,
  other_earnings: 0,
  other_deductions: 0,
  compensation: null as number | null,
})

async function load(): Promise<void> {
  settlement.value = await hrApi.settlement(props.id)
  const s = settlement.value
  Object.assign(edit, {
    last_day: day(s.last_day),
    leave_days: Number(s.leave_days),
    other_earnings: Number(s.other_earnings),
    other_deductions: Number(s.other_deductions),
    compensation: Number(s.compensation) || null,
  })
}
onMounted(load)

async function run(action: () => Promise<unknown>, done?: string): Promise<void> {
  busy.value = true
  try {
    await action()
    if (done) toast.success(done)
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

const recalculate = () => {
  const s = settlement.value!
  return run(() => hrApi.updateSettlement(props.id, { reason: s.reason, notice_on: s.notice_on, ...edit }), t('hr.saved'))
}
const clearance = ref<Clearance | null>(null)
async function loadClearance(): Promise<void> {
  clearance.value = await lifecycleApi.clearance(props.id)
}
onMounted(loadClearance)
/** Company assets still held: taken back or disposed of as lost before approving or paying. */
const heldAssets = computed(() => (clearance.value?.items ?? []).filter((i) => i.final))
const approve = async () => {
  const blocked = (clearance.value?.blocking ?? 0) > 0
  if (!(await ask.confirm(blocked ? t('hr.eos.override_confirm') : t('hr.eos.confirm_approve')))) return
  return run(() => lifecycleApi.approveSettlement(props.id, blocked), t('hr.eos.approved'))
}
const format = useFormat()
/** Paying is final: it asks first, with the amount. */
async function pay(): Promise<void> {
  if (!(await ask.confirm(t('hr.eos.confirm_pay', { amount: format.money(settlement.value!.net) })))) return
  await run(() => hrApi.settlementAction(props.id, 'pay'), t('hr.eos.paid'))
}
async function withdraw(): Promise<void> {
  if (!(await ask.confirm(t('hr.eos.confirm_withdraw')))) return
  const employee = settlement.value!.employee_id
  await run(() => hrApi.withdrawSettlement(props.id))
  await router.push({ name: 'people.employee', params: { id: employee } })
}
</script>

<template>
  <div>
    <PageLoader v-if="!settlement" />
    <template v-else>
      <PageHeader :title="t('hr.end_of_service')" :subtitle="name(settlement.employee)">
        <template #actions>
          <StatusBadge :status="settlement.status ?? 'draft'" />
          <AppButton :to="{ name: 'people.exit-interview', params: { id } }">{{ t('hr.exit.title') }}</AppButton>
          <AppButton :icon="Printer" :to="{ name: 'print.settlement', params: { id } }">{{ t('hr.print') }}</AppButton>
          <AppButton v-if="settlement.status === 'draft'" variant="ghost" :loading="busy" @click="withdraw">{{
            t('hr.eos.withdraw')
          }}</AppButton>
          <AppButton
            v-if="settlement.status === 'draft'"
            variant="primary"
            :loading="busy"
            :disabled="heldAssets.length > 0"
            @click="approve"
            >{{ t('hr.eos.approve') }}</AppButton
          >
          <AppButton
            v-if="settlement.status === 'approved'"
            variant="primary"
            :loading="busy"
            :disabled="heldAssets.length > 0"
            @click="pay"
            >{{ t('hr.eos.mark_paid') }}</AppButton
          >
        </template>
      </PageHeader>
      <PeopleTabs />
      <div class="grid gap-5 lg:grid-cols-3">
        <AppCard class="lg:col-span-2" :title="t('hr.eos.settlement')"><SettlementFigures :settlement="settlement" /></AppCard>
        <AppCard class="lg:col-span-2" :title="t('hr.eos.clearance')">
          <ul v-if="clearance?.items.length" class="mb-4 space-y-2">
            <li
              v-for="item in clearance.items"
              :key="item.key"
              class="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm"
              :class="item.blocking ? 'bg-danger/10 text-danger' : 'bg-warning/10 text-ink'"
            >
              <span>{{ locale === 'ar' ? item.label_ar : item.label_en }}</span>
              <span class="text-xs">{{ item.detail }}</span>
            </li>
          </ul>
          <p v-else-if="clearance" class="mb-4 rounded-lg bg-success/10 px-3 py-2 text-sm text-success">{{ t('hr.eos.nothing_held') }}</p>
          <p v-if="heldAssets.length" class="mb-4 text-sm font-medium text-danger">{{ t('hr.eos.assets_block') }}</p>
          <ChecklistPanel v-if="clearance?.checklist" :checklist="clearance.checklist" @changed="loadClearance" />
          <p class="mt-3 text-xs text-muted">{{ t('hr.eos.clearance_hint') }}</p>
        </AppCard>
        <AppCard v-if="settlement.status === 'draft'" :title="t('hr.eos.adjust')">
          <div class="space-y-4">
            <AppInput v-model="edit.last_day" type="date" :label="t('hr.eos.last_day')" />
            <AppInput v-model="edit.leave_days" type="number" step="0.01" min="0" :label="t('hr.eos.leave_days_override')" />
            <AppInput
              v-model="edit.compensation"
              type="number"
              step="0.01"
              min="0"
              :label="t('hr.eos.compensation')"
              :hint="t('hr.eos.compensation_hint')"
            />
            <AppInput v-model="edit.other_earnings" type="number" step="0.01" min="0" :label="t('hr.eos.other_earnings')" />
            <AppInput v-model="edit.other_deductions" type="number" step="0.01" min="0" :label="t('hr.eos.other_deductions')" />
            <AppButton block :loading="busy" @click="recalculate">{{ t('hr.eos.recalculate') }}</AppButton>
          </div>
          <p class="mt-4 text-xs text-muted">{{ t('hr.eos.approve_hint') }}</p>
        </AppCard>
      </div>
    </template>
  </div>
</template>
