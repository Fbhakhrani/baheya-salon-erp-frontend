<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useToast } from '@/composables/useToast'
import { hrApi, meApi } from '../api'
import { errorMessage, LETTER_TYPES, usePeople, validationErrors } from '../util'
import EmployeeSelect from './EmployeeSelect.vue'

/** HR issues a letter at once; an employee (`self`) asks HR for one. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ employeeId?: string | null; self?: boolean }>()
const emit = defineEmits<{ saved: [] }>()

const { t, options } = usePeople()
const router = useRouter()
const toast = useToast()
const form = reactive({
  employee_id: null as string | null,
  type: 'salary_certificate',
  addressed_to: '',
  language: 'ar',
  show_salary: true,
  note: '',
})
const errors = ref<Record<string, string>>({})
const saving = ref(false)

watch(open, (value) => {
  if (value)
    Object.assign(form, {
      employee_id: props.employeeId ?? null,
      type: 'salary_certificate',
      addressed_to: '',
      language: 'ar',
      show_salary: true,
      note: '',
    })
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    if (props.self) {
      const { employee_id: _, ...rest } = form
      await meApi.requestLetter(rest)
      toast.success(t('hr.letter_requested'))
      open.value = false
      emit('saved')
    } else {
      const letter = await hrApi.writeLetter({ ...form })
      open.value = false
      await router.push({ name: 'print.letter', params: { id: letter.id } })
    }
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="self ? t('hr.request_letter') : t('hr.issue_letter')">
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
        v-model="form.type"
        :label="t('hr.letter_type')"
        :options="options('hr.letter_types', LETTER_TYPES)"
        :error="errors.type"
      />
      <AppSelect
        v-model="form.language"
        :label="t('hr.language')"
        :options="[
          { value: 'ar', label: 'العربية' },
          { value: 'en', label: 'English' },
        ]"
      />
      <AppInput
        v-model="form.addressed_to"
        class="sm:col-span-2"
        :label="t('hr.addressed_to')"
        :placeholder="t('hr.addressed_to_hint')"
        :error="errors.addressed_to"
      />
      <AppCheckbox
        v-if="form.type === 'salary_certificate' || form.type === 'introduction'"
        v-model="form.show_salary"
        class="sm:col-span-2"
        :label="t('hr.show_salary')"
      />
      <AppInput v-if="self" v-model="form.note" class="sm:col-span-2" :label="t('hr.note_to_hr')" :error="errors.note" />
    </div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="saving" @click="save">{{ self ? t('hr.send_request') : t('hr.issue_and_print') }}</AppButton>
    </template>
  </AppDialog>
</template>
