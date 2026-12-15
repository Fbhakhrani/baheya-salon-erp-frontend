<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useToast } from '@/composables/useToast'
import { hrApi } from '../api'
import type { EmployeeDocument } from '../types'
import { DOCUMENT_TYPES, errorMessage, usePeople, validationErrors } from '../util'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ employeeId: string; document?: EmployeeDocument | null }>()
const emit = defineEmits<{ saved: [] }>()

const { t, options, day } = usePeople()
const toast = useToast()
const form = reactive({ type: 'iqama', number: '', issued_on: '', expires_on: '', notes: '', file: null as File | null })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

watch(open, (value) => {
  if (!value) return
  const d = props.document
  Object.assign(form, {
    type: d?.type ?? 'iqama',
    number: d?.number ?? '',
    issued_on: day(d?.issued_on),
    expires_on: day(d?.expires_on),
    notes: d?.notes ?? '',
    file: null,
  })
  errors.value = {}
})

async function save(): Promise<void> {
  saving.value = true
  try {
    await hrApi.saveDocument(props.employeeId, { ...form }, props.document?.id)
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
  <AppDialog v-model:open="open" :title="document ? t('hr.edit_document') : t('hr.add_document')">
    <div class="grid gap-4 sm:grid-cols-2">
      <AppSelect
        v-model="form.type"
        :label="t('hr.document_type')"
        :options="options('hr.document_types', DOCUMENT_TYPES)"
        :error="errors.type"
      />
      <AppInput v-model="form.number" :label="t('hr.document_number')" :error="errors.number" dir="ltr" />
      <AppInput v-model="form.issued_on" type="date" :label="t('hr.issued_on')" :error="errors.issued_on" />
      <AppInput v-model="form.expires_on" type="date" :label="t('hr.expires_on')" :error="errors.expires_on" />
      <AppInput v-model="form.notes" class="sm:col-span-2" :label="t('hr.notes')" :error="errors.notes" />
      <AppField class="sm:col-span-2" :label="t('hr.scan')" :error="errors.file" :hint="t('hr.scan_hint')">
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          class="block w-full text-sm"
          @change="form.file = ($event.target as HTMLInputElement).files?.[0] ?? null"
        />
      </AppField>
    </div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="saving" @click="save">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
