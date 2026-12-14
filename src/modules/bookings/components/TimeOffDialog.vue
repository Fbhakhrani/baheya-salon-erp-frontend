<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useToast } from '@/composables/useToast'
import { bookingsApi } from '@/modules/bookings/api'
import { clock } from '@/modules/bookings/time'
import type { StaffRef, TimeOff } from '@/types/api'

const open = defineModel<boolean>('open', { default: false })
/** Add a break, leave or training block, or remove one. */
const props = defineProps<{
  branchId: string
  timezone: string
  date: string
  staff: StaffRef[]
  existing?: TimeOff | null
  staffId?: string | null
  start?: string | null
}>()
const emit = defineEmits<{ saved: [] }>()

const { t, locale } = useI18n()
const toast = useToast()
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const generalError = ref('')
const form = reactive({ staff_member_id: null as string | null, date: '', start: '', end: '', reason: '' })

const local = (s: StaffRef) => (locale.value === 'ar' && s.name_ar) || s.name_en
const staffOptions = computed(() => props.staff.map((s) => ({ value: s.id, label: local(s) })))
const reasons = computed(() => [
  t('bookings.reasons.break'),
  t('bookings.reasons.prayer'),
  t('bookings.reasons.leave'),
  t('bookings.reasons.training'),
])

watch(open, (value) => {
  if (!value) return
  errors.value = {}
  generalError.value = ''
  const start = props.start ?? '13:00'
  const [h, m] = start.split(':').map(Number) as [number, number]
  form.staff_member_id = props.staffId ?? props.staff[0]?.id ?? null
  form.date = props.date
  form.start = start
  form.end = `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  form.reason = ''
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  generalError.value = ''
  try {
    await bookingsApi.addTimeOff({
      ...form,
      staff_member_id: form.staff_member_id ?? '',
      branch_id: props.branchId,
      reason: form.reason || null,
    })
    toast.success(t('bookings.time_off_added'))
    emit('saved')
    open.value = false
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
    else generalError.value = errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.existing) return
  saving.value = true
  try {
    await bookingsApi.removeTimeOff(props.existing.id)
    toast.success(t('bookings.time_off_removed'))
    emit('saved')
    open.value = false
  } catch (e) {
    generalError.value = errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="existing ? t('bookings.time_off') : t('bookings.add_time_off')">
    <div v-if="existing" class="text-sm">
      <p class="font-medium text-ink">
        {{ staff.find((s) => s.id === existing!.staff_member_id) ? local(staff.find((s) => s.id === existing!.staff_member_id)!) : '' }}
      </p>
      <p class="mt-1 text-ink-soft" dir="ltr">{{ clock(existing.starts_at, timezone) }} – {{ clock(existing.ends_at, timezone) }}</p>
      <p v-if="existing.reason" class="mt-1 text-muted">{{ existing.reason }}</p>
      <p v-if="generalError" class="mt-3 text-sm text-danger" role="alert">{{ generalError }}</p>
    </div>
    <form v-else id="time-off-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="save">
      <AppSelect
        v-model="form.staff_member_id"
        class="sm:col-span-2"
        :options="staffOptions"
        :label="t('bookings.staff')"
        :error="errors.staff_member_id"
      />
      <AppInput v-model="form.date" type="date" :label="t('bookings.date')" :error="errors.date" class="sm:col-span-2" />
      <AppInput v-model="form.start" type="time" :label="t('bookings.from')" dir="ltr" :error="errors.start" />
      <AppInput v-model="form.end" type="time" :label="t('bookings.to')" dir="ltr" :error="errors.end" />
      <div class="sm:col-span-2">
        <AppInput v-model="form.reason" :label="t('bookings.reason')" list="time-off-reasons" :error="errors.reason" />
        <datalist id="time-off-reasons"><option v-for="r in reasons" :key="r" :value="r" /></datalist>
      </div>
      <p v-if="generalError" class="text-sm text-danger sm:col-span-2" role="alert">{{ generalError }}</p>
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton v-if="existing" variant="danger" :loading="saving" @click="remove">{{ t('bookings.remove_time_off') }}</AppButton>
      <AppButton v-else variant="primary" type="submit" form="time-off-form" :loading="saving">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
