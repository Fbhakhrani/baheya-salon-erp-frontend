<script setup lang="ts">
import { Wallet } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import { shiftsApi, type CashShift } from './api'
import ShiftSummary from './ShiftSummary.vue'

/**
 * The cashier's till at this branch: open it with the float in the drawer, put cash in or take
 * it out during the day, and count it at the end of the shift.
 */
const props = defineProps<{ branchId: string | null }>()
const emit = defineEmits<{ change: [shift: CashShift | null] }>()
const { t } = useI18n()
const toast = useToast()

const shift = ref<CashShift | null>(null)
const open = ref(false)
const mode = ref<'view' | 'in' | 'out' | 'close'>('view')
const amount = ref<string | number | null>('')
const reason = ref('')
const notes = ref('')
const saving = ref(false)
const error = ref('')

async function load(): Promise<void> {
  shift.value = props.branchId ? await shiftsApi.current(props.branchId) : null
  emit('change', shift.value)
}
watch(() => props.branchId, load, { immediate: true })
defineExpose({ load })

async function show(): Promise<void> {
  mode.value = 'view'
  amount.value = shift.value ? '' : 0
  reason.value = ''
  notes.value = ''
  error.value = ''
  if (shift.value) await load()
  open.value = true
}

async function run(action: () => Promise<unknown>, done: string): Promise<void> {
  saving.value = true
  error.value = ''
  try {
    await action()
    toast.success(done)
    await load()
    mode.value = 'view'
    amount.value = ''
    reason.value = ''
  } catch (e) {
    const invalid = validationErrors(e)
    error.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}

function start(): Promise<void> {
  return run(async () => {
    if (props.branchId) await shiftsApi.open(props.branchId, Number(amount.value || 0))
    open.value = false
  }, t('shifts.opened'))
}

function move(): Promise<void> {
  const kind = mode.value === 'in' ? 'in' : 'out'
  return run(async () => {
    if (shift.value) await shiftsApi.move(shift.value.id, kind, Number(amount.value), reason.value)
  }, t('shifts.recorded'))
}

function close(): Promise<void> {
  return run(async () => {
    if (shift.value) await shiftsApi.close(shift.value.id, Number(amount.value || 0), notes.value || null)
    open.value = false
  }, t('shifts.closed'))
}
</script>

<template>
  <AppButton :icon="Wallet" :variant="shift ? 'secondary' : 'primary'" @click="show">
    {{ shift ? t('shifts.till', { code: shift.code }) : t('shifts.open_till') }}
  </AppButton>

  <AppDialog v-model:open="open" :title="shift ? t('shifts.till', { code: shift.code }) : t('shifts.open_till')">
    <template v-if="!shift">
      <p class="mb-4 text-sm text-ink-soft">{{ t('shifts.open_intro') }}</p>
      <AppInput v-model="amount" type="number" min="0" step="0.01" :label="t('shifts.opening_cash')" required />
    </template>

    <template v-else-if="mode === 'view'">
      <ShiftSummary :shift="shift" />
      <ul v-if="shift.movements?.length" class="mt-4 space-y-1 text-xs text-ink-soft">
        <li v-for="m in shift.movements" :key="m.id" class="flex justify-between gap-3">
          <span>{{ m.kind === 'in' ? t('shifts.cash_in') : t('shifts.cash_out') }} · {{ m.reason }}</span>
          <span class="tabular-nums">{{ m.kind === 'out' ? '−' : '' }}{{ m.amount }}</span>
        </li>
      </ul>
    </template>

    <template v-else-if="mode === 'in' || mode === 'out'">
      <div class="grid gap-3">
        <AppInput v-model="amount" type="number" min="0.01" step="0.01" :label="t('shifts.amount')" required />
        <AppInput v-model="reason" :label="t('shifts.reason')" :placeholder="t(`shifts.reason_hint_${mode}`)" required />
      </div>
    </template>

    <template v-else>
      <p class="mb-4 text-sm text-ink-soft">{{ t('shifts.close_intro') }}</p>
      <div class="grid gap-3">
        <AppInput v-model="amount" type="number" min="0" step="0.01" :label="t('shifts.counted_cash')" required />
        <AppTextarea v-model="notes" :label="t('shifts.notes')" />
      </div>
    </template>

    <p v-if="error" class="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ error }}</p>

    <template #footer>
      <template v-if="!shift">
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="saving" @click="start">{{ t('shifts.open_till') }}</AppButton>
      </template>
      <template v-else-if="mode === 'view'">
        <AppButton @click="mode = 'in'">{{ t('shifts.cash_in') }}</AppButton>
        <AppButton @click="mode = 'out'">{{ t('shifts.cash_out') }}</AppButton>
        <AppButton variant="primary" @click="mode = 'close'">{{ t('shifts.close_till') }}</AppButton>
      </template>
      <template v-else>
        <AppButton @click="mode = 'view'">{{ t('common.back') }}</AppButton>
        <AppButton
          :variant="mode === 'close' ? 'danger' : 'primary'"
          :loading="saving"
          :disabled="mode !== 'close' && (!Number(amount) || !reason.trim())"
          @click="mode === 'close' ? close() : move()"
          >{{ mode === 'close' ? t('shifts.close_till') : t('common.save') }}</AppButton
        >
      </template>
    </template>
  </AppDialog>
</template>
