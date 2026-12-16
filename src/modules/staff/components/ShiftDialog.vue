<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import ColorInput from '@/components/ui/ColorInput.vue'
import { useToast } from '@/composables/useToast'
import { shiftsApi, type ShiftInput } from '@/modules/staff/api'
import { shiftMinutes, shiftTimes } from '@/modules/staff/shifts'
import type { StaffShift } from '@/types/api'

/** Creates or edits a shift. Changing its times moves everyone on it. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ shift: StaffShift | null }>()
const emit = defineEmits<{ saved: [StaffShift] }>()

const { t } = useI18n()
const toast = useToast()
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const form = reactive<ShiftInput>({
  name_en: '',
  name_ar: null,
  starts_at: '10:00',
  ends_at: '22:00',
  all_day: false,
  color: null,
  is_active: true,
})

watch(open, (o) => {
  if (!o) return
  errors.value = {}
  const s = props.shift
  Object.assign(
    form,
    s
      ? {
          name_en: s.name_en,
          name_ar: s.name_ar,
          starts_at: s.starts_at,
          ends_at: s.ends_at,
          all_day: s.all_day,
          color: s.color,
          is_active: s.is_active,
        }
      : { name_en: '', name_ar: null, starts_at: '10:00', ends_at: '22:00', all_day: false, color: null, is_active: true },
  )
})

/** "10 AM – 10 PM" from the times, when the name is still empty. */
function suggestName(): void {
  if (form.name_en.trim()) return
  const label = (time: string) => {
    const [h, m] = time.split(':').map(Number)
    return `${h! % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h! < 12 ? 'AM' : 'PM'}`
  }
  form.name_en = form.all_day ? '24 hours' : `${label(form.starts_at)} – ${label(form.ends_at)}`
}

const length = computed(() => (form.starts_at === form.ends_at && !form.all_day ? null : Math.round((shiftMinutes(form) / 60) * 10) / 10))

async function save(): Promise<void> {
  suggestName()
  saving.value = true
  errors.value = {}
  try {
    const input = { ...form, name_ar: form.name_ar || null }
    const saved = props.shift ? await shiftsApi.update(props.shift.id, input) : await shiftsApi.create(input)
    toast.success(props.shift ? t('staff_shifts.saved') : t('staff_shifts.created'))
    emit('saved', saved)
    open.value = false
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="shift ? t('staff_shifts.edit') : t('staff_shifts.new')">
    <form class="space-y-4" @submit.prevent="save">
      <AppCheckbox v-model="form.all_day" :label="t('staff_shifts.all_day')" :description="t('staff_shifts.all_day_hint')" />
      <div v-if="!form.all_day" class="grid grid-cols-2 gap-3">
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('staff_shifts.starts') }}</span>
          <input
            v-model="form.starts_at"
            type="time"
            dir="ltr"
            required
            class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm"
          />
          <span v-if="errors.starts_at" class="mt-1 block text-xs text-danger">{{ errors.starts_at }}</span>
        </label>
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('staff_shifts.ends') }}</span>
          <input
            v-model="form.ends_at"
            type="time"
            dir="ltr"
            required
            class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm"
          />
          <span v-if="errors.ends_at" class="mt-1 block text-xs text-danger">{{ errors.ends_at }}</span>
        </label>
        <p class="col-span-2 -mt-1 text-xs text-muted">
          <span dir="ltr">{{ shiftTimes(form, t) }}</span>
          <template v-if="length !== null"> · {{ t('staff_shifts.length', { hours: length }) }}</template>
        </p>
      </div>
      <AppInput
        v-model="form.name_en"
        :label="t('staff_shifts.name_en')"
        :error="errors.name_en"
        :placeholder="t('staff_shifts.name_placeholder')"
        @focus="suggestName"
      />
      <AppInput v-model="form.name_ar" :label="t('staff_shifts.name_ar')" dir="rtl" :error="errors.name_ar" />
      <div class="flex items-center justify-between gap-4">
        <ColorInput v-model="form.color" :label="t('staff_shifts.color')" />
        <AppCheckbox v-model="form.is_active" :label="t('staff_shifts.active')" />
      </div>
      <p v-if="shift?.staff_count" class="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
        {{ t('staff_shifts.change_warning', { n: shift.staff_count }) }}
      </p>
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="saving" @click="save">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
