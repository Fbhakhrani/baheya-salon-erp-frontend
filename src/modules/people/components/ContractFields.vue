<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useFormat } from '@/composables/useFormat'
import type { Named } from '../types'
import { usePeople } from '../util'

export interface ContractInput {
  type: 'fixed' | 'indefinite'
  starts_on: string
  ends_on: string | null
  probation_days: number
  annual_leave_days: number
  weekly_days: number
  daily_hours: number
  basic_salary: number | string
  housing_allowance: number | string
  housing_in_kind: boolean
  transport_allowance: number | string
  qiwa_number: string | null
  allowances: { allowance_type_id: string; amount: number | string }[]
}

/** The terms of a contract: type and dates, probation, leave, hours and pay (Articles 53, 98, 109). */
const contract = defineModel<ContractInput>({ required: true })
defineProps<{ errors: Record<string, string>; prefix?: string; allowanceTypes: Named[]; showStart?: boolean }>()

const { t, options, name } = usePeople()
const format = useFormat()

const total = computed(
  () =>
    Number(contract.value.basic_salary || 0) +
    (contract.value.housing_in_kind ? 0 : Number(contract.value.housing_allowance || 0)) +
    Number(contract.value.transport_allowance || 0) +
    contract.value.allowances.reduce((sum, a) => sum + Number(a.amount || 0), 0),
)
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    <AppSelect
      v-model="contract.type"
      :label="t('hr.contract_type')"
      :options="options('hr.contract_types', ['indefinite', 'fixed'])"
      :error="errors[`${prefix ?? ''}type`]"
      required
    />
    <AppInput
      v-if="showStart"
      v-model="contract.starts_on"
      type="date"
      :label="t('hr.starts_on')"
      :error="errors[`${prefix ?? ''}starts_on`]"
      required
    />
    <AppInput
      v-if="contract.type === 'fixed'"
      v-model="contract.ends_on"
      type="date"
      :label="t('hr.ends_on')"
      :error="errors[`${prefix ?? ''}ends_on`]"
    />
    <AppInput
      v-model.number="contract.probation_days"
      type="number"
      min="0"
      max="180"
      :label="t('hr.probation_days')"
      :hint="t('hr.probation_hint')"
      :error="errors[`${prefix ?? ''}probation_days`]"
    />
    <AppInput
      v-model.number="contract.annual_leave_days"
      type="number"
      min="21"
      max="90"
      :label="t('hr.annual_leave_days')"
      :hint="t('hr.annual_leave_hint')"
      :error="errors[`${prefix ?? ''}annual_leave_days`]"
    />
    <AppInput
      v-model.number="contract.weekly_days"
      type="number"
      min="1"
      max="6"
      :label="t('hr.weekly_days')"
      :error="errors[`${prefix ?? ''}weekly_days`]"
    />
    <AppInput
      v-model.number="contract.daily_hours"
      type="number"
      min="1"
      max="9"
      :label="t('hr.daily_hours')"
      :hint="t('hr.daily_hours_hint')"
      :error="errors[`${prefix ?? ''}daily_hours`]"
    />
    <AppInput v-model="contract.qiwa_number" :label="t('hr.qiwa_number')" :error="errors[`${prefix ?? ''}qiwa_number`]" dir="ltr" />
  </div>

  <h3 class="mt-6 mb-3 text-sm font-semibold text-ink">{{ t('hr.monthly_pay') }}</h3>
  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    <AppInput
      v-model="contract.basic_salary"
      type="number"
      min="0"
      step="0.01"
      :label="t('hr.basic_salary')"
      :error="errors[`${prefix ?? ''}basic_salary`]"
      required
    />
    <div>
      <AppInput
        v-model="contract.housing_allowance"
        type="number"
        min="0"
        step="0.01"
        :label="t('hr.housing_allowance')"
        :disabled="contract.housing_in_kind"
        :error="errors[`${prefix ?? ''}housing_allowance`]"
      />
      <div class="mt-2">
        <AppCheckbox v-model="contract.housing_in_kind" :label="t('hr.housing_in_kind')" :description="t('hr.housing_in_kind_hint')" />
      </div>
    </div>
    <AppInput
      v-model="contract.transport_allowance"
      type="number"
      min="0"
      step="0.01"
      :label="t('hr.transport_allowance')"
      :error="errors[`${prefix ?? ''}transport_allowance`]"
    />
  </div>
  <div v-for="(allowance, index) in contract.allowances" :key="index" class="mt-3 flex items-end gap-3">
    <AppSelect
      v-model="allowance.allowance_type_id"
      class="flex-1"
      :label="t('hr.allowance')"
      :options="allowanceTypes.map((a) => ({ value: a.id, label: name(a) }))"
      :error="errors[`${prefix ?? ''}allowances.${index}.allowance_type_id`]"
    />
    <AppInput
      v-model="allowance.amount"
      type="number"
      min="0"
      step="0.01"
      :label="t('hr.amount')"
      :error="errors[`${prefix ?? ''}allowances.${index}.amount`]"
    />
    <AppButton variant="ghost" :icon="Trash2" :aria-label="t('common.delete')" @click="contract.allowances.splice(index, 1)" />
  </div>
  <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
    <AppButton
      v-if="allowanceTypes.length"
      size="sm"
      :icon="Plus"
      @click="contract.allowances.push({ allowance_type_id: allowanceTypes[0]!.id, amount: 0 })"
      >{{ t('hr.add_allowance') }}</AppButton
    >
    <span v-else />
    <p class="text-sm">
      {{ t('hr.monthly_total') }}: <strong class="tabular-nums">{{ format.money(total) }}</strong>
    </p>
  </div>
</template>
