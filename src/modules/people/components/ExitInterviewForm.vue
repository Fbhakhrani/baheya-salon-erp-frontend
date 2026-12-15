<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import type { ExitInterview } from '../types'
import { errorMessage, today, usePeople, validationErrors } from '../util'

/** The exit interview questions, filled in by HR (with private notes) or by the leaver. */
const props = defineProps<{
  interview: ExitInterview
  reasons: string[]
  topics: string[]
  hr?: boolean
  save: (values: Record<string, unknown>) => Promise<ExitInterview>
}>()
const emit = defineEmits<{ saved: [interview: ExitInterview] }>()

const { t, day } = usePeople()
const toast = useToast()
const busy = ref(false)
const errors = ref<Record<string, string>>({})
interface ExitForm {
  reasons: string[]
  ratings: Record<string, number>
  would_rejoin: boolean | null
  would_recommend: boolean | null
  liked_most: string
  improve: string
  comments: string
  hr_notes: string
  held_on: string
}
const form = reactive<ExitForm>({
  reasons: [],
  ratings: {},
  would_rejoin: null,
  would_recommend: null,
  liked_most: '',
  improve: '',
  comments: '',
  hr_notes: '',
  held_on: today(),
})
const readonly = () => props.interview.status === 'completed' && !props.hr

watch(
  () => props.interview,
  (i) => {
    Object.assign(form, {
      reasons: [...(i.reasons ?? [])],
      ratings: { ...(i.ratings ?? {}) },
      would_rejoin: i.would_rejoin,
      would_recommend: i.would_recommend,
      liked_most: i.liked_most ?? '',
      improve: i.improve ?? '',
      comments: i.comments ?? '',
      hr_notes: i.hr_notes ?? '',
      held_on: day(i.held_on) || today(),
    })
  },
  { immediate: true },
)

function toggleReason(reason: string): void {
  if (readonly()) return
  const index = form.reasons.indexOf(reason)
  if (index >= 0) form.reasons.splice(index, 1)
  else if (form.reasons.length < 5) form.reasons.push(reason)
}

async function submit(complete: boolean): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    const { hr_notes, held_on, ...answers } = form
    const saved = await props.save({ ...answers, ...(props.hr ? { hr_notes, held_on } : {}), complete })
    toast.success(complete ? t('hr.exit.completed') : t('hr.saved'))
    emit('saved', saved)
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <AppCard :title="t('hr.exit.why')">
      <p class="mb-3 text-sm text-muted">{{ t('hr.exit.why_hint') }}</p>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="reason in reasons"
          :key="reason"
          type="button"
          class="rounded-full border px-3 py-1.5 text-sm"
          :class="
            form.reasons.includes(reason)
              ? 'border-primary bg-primary text-white'
              : 'border-line bg-surface text-ink-soft hover:bg-surface-muted'
          "
          :aria-pressed="form.reasons.includes(reason)"
          @click="toggleReason(reason)"
        >
          {{ t(`hr.exit.reasons.${reason}`) }}
        </button>
      </div>
      <p v-if="errors.reasons" class="mt-2 text-xs text-danger">{{ errors.reasons }}</p>
    </AppCard>

    <AppCard :title="t('hr.exit.ratings')" :padded="false">
      <table class="w-full text-sm">
        <tbody>
          <tr v-for="topic in topics" :key="topic" class="border-b border-line last:border-0">
            <td class="px-5 py-3">{{ t(`hr.exit.topics.${topic}`) }}</td>
            <td class="px-5 py-3 text-end">
              <span class="inline-flex gap-1">
                <button
                  v-for="n in 5"
                  :key="n"
                  type="button"
                  class="size-8 rounded-full text-xs"
                  :class="form.ratings[topic] === n ? 'bg-ink text-white' : 'bg-surface-muted'"
                  :disabled="readonly()"
                  :aria-label="`${t(`hr.exit.topics.${topic}`)} ${n}`"
                  @click="form.ratings[topic] = n"
                >
                  {{ n }}
                </button>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="px-5 py-3 text-xs text-muted">{{ t('hr.exit.scale') }}</p>
    </AppCard>

    <AppCard :title="t('hr.exit.more')">
      <div class="grid gap-4 sm:grid-cols-2">
        <div v-for="field in ['would_rejoin', 'would_recommend'] as const" :key="field">
          <p class="mb-2 text-sm font-medium text-ink-soft">{{ t(`hr.exit.${field}`) }}</p>
          <div class="flex gap-2">
            <button
              v-for="answer in [true, false]"
              :key="String(answer)"
              type="button"
              class="rounded-lg border px-4 py-1.5 text-sm"
              :class="form[field] === answer ? 'border-primary bg-primary text-white' : 'border-line'"
              :disabled="readonly()"
              @click="form[field] = answer"
            >
              {{ answer ? t('hr.exit.yes') : t('hr.exit.no') }}
            </button>
          </div>
        </div>
        <AppTextarea v-model="form.liked_most" :label="t('hr.exit.liked_most')" :rows="3" :disabled="readonly()" />
        <AppTextarea v-model="form.improve" :label="t('hr.exit.improve')" :rows="3" :disabled="readonly()" />
        <AppTextarea v-model="form.comments" class="sm:col-span-2" :label="t('hr.exit.comments')" :rows="3" :disabled="readonly()" />
      </div>
    </AppCard>

    <AppCard v-if="hr" :title="t('hr.exit.hr_only')">
      <div class="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <AppInput v-model="form.held_on" type="date" :label="t('hr.exit.held_on')" />
        <AppTextarea v-model="form.hr_notes" :label="t('hr.exit.hr_notes')" :hint="t('hr.exit.hr_notes_hint')" :rows="3" />
      </div>
    </AppCard>

    <div v-if="!readonly()" class="flex justify-end gap-2">
      <AppButton :loading="busy" @click="submit(false)">{{ t('hr.discipline.save_draft') }}</AppButton>
      <AppButton v-if="interview.status !== 'completed'" variant="primary" :loading="busy" @click="submit(true)">{{
        hr ? t('hr.exit.complete') : t('hr.exit.send')
      }}</AppButton>
    </div>
    <p v-else class="text-center text-sm text-success">{{ t('hr.exit.thanks') }}</p>
  </div>
</template>
