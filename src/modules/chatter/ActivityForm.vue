<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { validationErrors } from '@/app/http'
import { useSession } from '@/modules/auth/session'
import { ACTIVITY_TYPES, chatterApi, type Activity, type ActivityInput, type ActivityType } from './api'

/** Plan an activity on a record, or change one already planned. */
const props = defineProps<{ type: string; id: string; activity?: Activity | null }>()
const emit = defineEmits<{ saved: [activity: Activity]; cancel: [] }>()

const { t } = useI18n()
const session = useSession()

function day(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const form = ref<ActivityInput>({
  type: props.activity?.type ?? 'todo',
  summary: props.activity?.summary ?? '',
  note: props.activity?.note ?? '',
  assigned_to: props.activity?.assignee.id ?? session.user?.id ?? '',
  due_on: props.activity?.due_on ?? day(1),
})
const users = ref<{ value: string; label: string }[]>([])
const errors = ref<Record<string, string>>({})
const saving = ref(false)

const types = computed(() => ACTIVITY_TYPES.map((value) => ({ value, label: t(`chatter.types.${value}`) })))
const quick = computed(() => [
  { label: t('chatter.today'), value: day(0) },
  { label: t('chatter.tomorrow'), value: day(1) },
  { label: t('chatter.in_a_week'), value: day(7) },
])

onMounted(async () => {
  users.value = (await chatterApi.users()).map((u) => ({ value: u.id, label: u.name }))
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const input = { ...form.value, note: form.value.note || null }
    const saved = props.activity
      ? await chatterApi.updateActivity(props.activity.id, input)
      : await chatterApi.schedule(props.type, props.id, input)
    emit('saved', saved)
  } catch (e) {
    const invalid = validationErrors(e)
    if (!invalid) throw e
    errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
  } finally {
    saving.value = false
  }
}

const pickType = (value: ActivityType | null | undefined): void => {
  if (value) form.value.type = value
}
</script>

<template>
  <form class="grid gap-3 rounded-lg border border-line bg-surface-muted/50 p-3" @submit.prevent="save">
    <div class="grid gap-3 sm:grid-cols-2">
      <AppSelect :model-value="form.type" :options="types" :label="t('chatter.activity_type')" @update:model-value="pickType" />
      <AppSelect v-model="form.assigned_to" :options="users" :label="t('chatter.assigned_to')" :error="errors.assigned_to" required />
    </div>
    <AppInput v-model="form.summary" :label="t('chatter.summary')" :error="errors.summary" maxlength="160" required />
    <div>
      <AppInput v-model="form.due_on" type="date" :label="t('chatter.due_on')" :error="errors.due_on" required />
      <div class="mt-1.5 flex flex-wrap gap-1.5">
        <button
          v-for="q in quick"
          :key="q.value"
          type="button"
          class="rounded-full border px-2.5 py-0.5 text-xs"
          :class="form.due_on === q.value ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-surface'"
          @click="form.due_on = q.value"
        >
          {{ q.label }}
        </button>
      </div>
    </div>
    <AppTextarea v-model="form.note" :label="t('chatter.activity_note')" :rows="2" />
    <div class="flex justify-end gap-2">
      <AppButton size="sm" @click="emit('cancel')">{{ t('common.cancel') }}</AppButton>
      <AppButton size="sm" variant="primary" type="submit" :loading="saving" :disabled="!form.summary.trim() || !form.assigned_to">{{
        activity ? t('common.save') : t('chatter.schedule')
      }}</AppButton>
    </div>
  </form>
</template>
