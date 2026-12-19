<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { hrApi } from '../api'
import type { Employee, Named } from '../types'
import { errorMessage, today, usePeople, validationErrors } from '../util'
import ContractFields, { type ContractInput } from './ContractFields.vue'

/** An employee's contracts, newest first: a new contract (its pay included) and removing an old one. */
const props = defineProps<{ employee: Employee }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = usePeople()
const session = useSession()
const format = useFormat()
const toast = useToast()

const contractOpen = ref(false)
const contractErrors = ref<Record<string, string>>({})
const busy = ref(false)
const allowanceTypes = ref<Named[]>([])
const contract = ref<ContractInput>(blankContract())

onMounted(async () => {
  if (session.can('hr.salaries')) allowanceTypes.value = await hrApi.list('allowance-types')
})

function blankContract(): ContractInput {
  const current = props.employee.contract
  return {
    type: current?.type ?? 'indefinite',
    starts_on: today(),
    ends_on: null,
    probation_days: 0,
    annual_leave_days: current?.annual_leave_days ?? 21,
    weekly_days: current?.weekly_days ?? 6,
    daily_hours: current?.daily_hours ?? 8,
    basic_salary: current?.salary?.basic ?? '',
    housing_allowance: current?.salary?.housing ?? 0,
    housing_in_kind: current?.salary?.housing_in_kind ?? false,
    transport_allowance: current?.salary?.transport ?? 0,
    qiwa_number: current?.qiwa_number ?? null,
    allowances: (current?.salary?.allowances ?? []).map((a) => ({ allowance_type_id: a.allowance_type_id, amount: a.amount })),
  }
}

function openContract(): void {
  contract.value = blankContract()
  contractErrors.value = {}
  contractOpen.value = true
}

async function saveContract(): Promise<void> {
  busy.value = true
  try {
    await hrApi.addContract(props.employee.id, { ...contract.value })
    contractOpen.value = false
    toast.success(t('hr.contract_saved'))
    emit('changed')
  } catch (error) {
    contractErrors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function removeContract(id: string): Promise<void> {
  if (!(await ask.confirm(t('hr.confirm_delete_contract')))) return
  try {
    await hrApi.removeContract(props.employee.id, id)
    emit('changed')
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
</script>

<template>
  <div>
    <AppCard :title="t('hr.contracts')">
      <template #actions>
        <AppButton v-if="session.can('hr.manage') && session.can('hr.salaries')" size="sm" :icon="Plus" @click="openContract">{{
          t('hr.new_contract')
        }}</AppButton>
      </template>
      <p class="mb-4 text-sm text-muted">{{ t('hr.contracts_hint') }}</p>
      <ul class="space-y-3">
        <li v-for="(c, index) in employee.contracts ?? []" :key="c.id" class="rounded-lg border border-line p-4 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="font-medium">
              {{ t(`hr.contract_types.${c.type}`) }} · {{ format.date(c.starts_on)
              }}<template v-if="c.ends_on"> → {{ format.date(c.ends_on) }}</template>
              <span v-if="index === 0" class="ms-2 rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">{{ t('hr.current') }}</span>
            </p>
            <AppButton
              v-if="(employee.contracts?.length ?? 0) > 1 && session.can('hr.salaries') && session.can('hr.manage')"
              size="sm"
              variant="ghost"
              :icon="Trash2"
              :aria-label="t('common.delete')"
              @click="removeContract(c.id)"
            />
          </div>
          <p class="mt-1 text-muted">
            {{
              t('hr.contract_summary', {
                probation: c.probation_days,
                leave: c.annual_leave_days,
                days: c.weekly_days,
                hours: c.daily_hours,
              })
            }}
          </p>
          <p v-if="c.salary" class="mt-1 tabular-nums">
            {{ t('hr.basic_salary') }} {{ format.money(c.salary.basic) }} · {{ t('hr.housing_allowance') }}
            {{ c.salary.housing_in_kind ? t('hr.in_kind') : format.money(c.salary.housing) }} · {{ t('hr.monthly_total') }}
            <strong>{{ format.money(c.salary.gross ?? 0) }}</strong>
          </p>
        </li>
      </ul>
    </AppCard>

    <AppDialog v-model:open="contractOpen" :title="t('hr.new_contract')" size="lg">
      <p class="mb-4 text-sm text-muted">{{ t('hr.new_contract_hint') }}</p>
      <ContractFields v-model="contract" :errors="contractErrors" :allowance-types="allowanceTypes" show-start />
      <template #footer>
        <AppButton @click="contractOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveContract">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
