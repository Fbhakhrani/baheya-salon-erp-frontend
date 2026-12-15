<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import { hrApi } from '../api'
import type { Settlement } from '../types'
import { errorMessage, SEPARATION_REASONS, today, usePeople, validationErrors } from '../util'
import SettlementFigures from './SettlementFigures.vue'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ employeeId: string }>()

const { t, options } = usePeople()
const router = useRouter()
const toast = useToast()

const form = reactive({
  reason: 'resignation',
  notice_on: today(),
  last_day: today(),
  leave_days: null as number | null,
  other_earnings: null as number | null,
  other_deductions: null as number | null,
  notes: '',
})
const preview = ref<Settlement | null>(null)
const errors = ref<Record<string, string>>({})
const busy = ref(false)

watch(open, (value) => {
  if (value) preview.value = null
})

function payload() {
  return Object.fromEntries(Object.entries(form).filter(([, v]) => v !== null && v !== ''))
}

async function calculate(): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    preview.value = await hrApi.previewSettlement(props.employeeId, payload())
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function start(): Promise<void> {
  busy.value = true
  try {
    const saved = await hrApi.startSettlement(props.employeeId, payload())
    open.value = false
    await router.push({ name: 'people.settlement', params: { id: saved.id } })
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('hr.end_of_service')" size="lg">
    <div class="grid gap-4 sm:grid-cols-3">
      <AppSelect
        v-model="form.reason"
        class="sm:col-span-3"
        :label="t('hr.eos.reason')"
        :options="options('hr.reasons', SEPARATION_REASONS)"
        :error="errors.reason"
        @change="preview = null"
      />
      <AppInput
        v-model="form.notice_on"
        type="date"
        :label="t('hr.eos.notice_on')"
        :hint="t('hr.eos.notice_hint')"
        :error="errors.notice_on"
        @change="preview = null"
      />
      <AppInput
        v-model="form.last_day"
        type="date"
        :label="t('hr.eos.last_day')"
        :error="errors.last_day"
        required
        @change="preview = null"
      />
      <AppInput
        v-model="form.leave_days"
        type="number"
        step="0.01"
        min="0"
        :label="t('hr.eos.leave_days_override')"
        :hint="t('hr.eos.leave_days_hint')"
        :error="errors.leave_days"
        @change="preview = null"
      />
      <AppInput
        v-model="form.other_earnings"
        type="number"
        step="0.01"
        min="0"
        :label="t('hr.eos.other_earnings')"
        :error="errors.other_earnings"
        @change="preview = null"
      />
      <AppInput
        v-model="form.other_deductions"
        type="number"
        step="0.01"
        min="0"
        :label="t('hr.eos.other_deductions')"
        :error="errors.other_deductions"
        @change="preview = null"
      />
    </div>
    <AppTextarea v-model="form.notes" class="mt-4" :label="t('hr.notes')" :rows="2" />
    <div v-if="preview" class="mt-5 rounded-lg border border-line p-4"><SettlementFigures :settlement="preview" /></div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton :loading="busy && !preview" @click="calculate">{{ t('hr.eos.calculate') }}</AppButton>
      <AppButton variant="primary" :disabled="!preview" :loading="busy && !!preview" @click="start">{{ t('hr.eos.start') }}</AppButton>
    </template>
  </AppDialog>
</template>
