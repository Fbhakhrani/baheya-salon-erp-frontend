<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import { leaveApi, meApi } from '../api'
import type { LeaveType } from '../types'
import { errorMessage, today, usePeople, validationErrors } from '../util'
import EmployeeSelect from './EmployeeSelect.vue'

/** Records leave for an employee (HR), or asks for leave (self-service, `self`). */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ employeeId?: string | null; self?: boolean; types?: LeaveType[] }>()
const emit = defineEmits<{ saved: [] }>()

const { t, name } = usePeople()
const toast = useToast()
const loaded = ref<LeaveType[]>([])
const types = computed(() => (props.types ?? loaded.value).filter((type) => type.is_active !== false))
const form = reactive({
  employee_id: null as string | null,
  leave_type_id: '',
  starts_on: today(),
  ends_on: today(),
  event_on: '',
  reason: '',
  attachment: null as File | null,
  approve: true,
})
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const type = computed(() => types.value.find((x) => x.id === form.leave_type_id))
const needsEvent = computed(() => ['paternity', 'bereavement', 'bereavement_sibling', 'marriage'].includes(type.value?.key ?? ''))

onMounted(async () => {
  if (!props.types) loaded.value = await leaveApi.types()
})
watch(open, (value) => {
  if (!value) return
  Object.assign(form, {
    employee_id: props.employeeId ?? null,
    leave_type_id: types.value[0]?.id ?? '',
    starts_on: today(),
    ends_on: today(),
    event_on: '',
    reason: '',
    attachment: null,
    approve: true,
  })
  errors.value = {}
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const { employee_id, approve, ...rest } = form
    if (props.self) await meApi.requestLeave(rest)
    else await leaveApi.record({ ...rest, employee_id, approve })
    toast.success(props.self ? t('hr.leave_requested') : t('hr.leave_recorded'))
    open.value = false
    emit('saved')
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="self ? t('hr.request_leave') : t('hr.record_leave')">
    <div class="grid gap-4 sm:grid-cols-2">
      <EmployeeSelect
        v-if="!self && !employeeId"
        v-model="form.employee_id"
        class="sm:col-span-2"
        :label="t('hr.employee')"
        :error="errors.employee_id"
        required
      />
      <AppSelect
        v-model="form.leave_type_id"
        class="sm:col-span-2"
        :label="t('hr.leave_type')"
        :options="types.map((x) => ({ value: x.id, label: name(x) }))"
        :error="errors.leave_type_id"
      />
      <AppInput v-model="form.starts_on" type="date" :label="t('hr.from')" :error="errors.starts_on" required />
      <AppInput v-model="form.ends_on" type="date" :label="t('hr.to')" :error="errors.ends_on" required />
      <AppInput
        v-if="needsEvent"
        v-model="form.event_on"
        type="date"
        class="sm:col-span-2"
        :label="t('hr.event_on')"
        :hint="t('hr.event_on_hint')"
        :error="errors.event_on"
      />
      <AppTextarea v-model="form.reason" class="sm:col-span-2" :label="t('hr.reason')" :rows="2" :error="errors.reason" />
      <AppField
        class="sm:col-span-2"
        :label="t('hr.attachment')"
        :hint="type?.requires_attachment ? t('hr.attachment_required') : t('hr.scan_hint')"
        :error="errors.attachment"
      >
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          class="block w-full text-sm"
          @change="form.attachment = ($event.target as HTMLInputElement).files?.[0] ?? null"
        />
      </AppField>
      <AppCheckbox v-if="!self" v-model="form.approve" class="sm:col-span-2" :label="t('hr.approve_now')" />
    </div>
    <p v-if="type?.max_days" class="mt-3 text-xs text-muted">{{ t('hr.max_days', { n: type.max_days }) }}</p>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="saving" @click="save">{{ self ? t('hr.send_request') : t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
