<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { CalendarClock, Check, CheckCircle2, ChevronDown, FileText, Mail, Pencil, Phone, Users, X, type LucideIcon } from 'lucide-vue-next'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useToast } from '@/composables/useToast'
import ActivityForm from '../ActivityForm.vue'
import { chatterApi, type Activity, type ActivityType } from '../api'
import { useChatterDates } from '../useChatterDates'

/** The activities planned on a record: mark one done with feedback, edit it or cancel it. */
defineProps<{ type: string; id: string; activities: Activity[] }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const toast = useToast()
const { due } = useChatterDates()

const ICONS: Record<ActivityType, LucideIcon> = {
  todo: CheckCircle2,
  call: Phone,
  meeting: Users,
  email: Mail,
  document: FileText,
  follow_up: CalendarClock,
}

const showPlanned = ref(true)
const editing = ref<string | null>(null)
const finishing = ref<string | null>(null)
const feedback = ref('')

function startFinish(activity: Activity): void {
  finishing.value = activity.id
  feedback.value = ''
}

async function markDone(activity: Activity): Promise<void> {
  await chatterApi.done(activity.id, feedback.value)
  finishing.value = null
  feedback.value = ''
  toast.success(t('chatter.done_toast'))
  emit('changed')
}

async function cancelActivity(activity: Activity): Promise<void> {
  if (!(await ask.confirm(t('chatter.cancel_activity_confirm', { summary: activity.summary })))) return
  await chatterApi.cancel(activity.id)
  emit('changed')
}

function saved(): void {
  editing.value = null
  emit('changed')
}
</script>

<template>
  <div class="border-b border-line px-4 py-3">
    <button
      type="button"
      class="flex w-full items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase"
      @click="showPlanned = !showPlanned"
    >
      <ChevronDown class="size-3.5 transition-transform" :class="showPlanned ? '' : '-rotate-90 rtl:rotate-90'" />
      {{ t('chatter.planned') }}
      <span class="rounded-full bg-surface-muted px-1.5 text-[11px] text-ink-soft normal-case">{{ activities.length }}</span>
    </button>
    <ul v-if="showPlanned" class="mt-2 space-y-2">
      <li v-for="a in activities" :key="a.id">
        <ActivityForm v-if="editing === a.id" :id="id" :type="type" :activity="a" @saved="saved" @cancel="editing = null" />
        <div v-else class="group rounded-lg border border-line border-s-4 px-3 py-2" :class="due(a).border">
          <div class="flex items-start gap-2">
            <component :is="ICONS[a.type]" class="mt-0.5 size-4 shrink-0 text-muted" />
            <div class="min-w-0 flex-1">
              <p class="text-sm leading-snug font-medium">{{ a.summary }}</p>
              <p class="mt-0.5 text-xs text-muted">
                <span class="font-medium" :class="due(a).tone">{{ due(a).label }}</span>
                · {{ t(`chatter.types.${a.type}`) }} · {{ a.assignee.name }}
              </p>
              <p v-if="a.note" class="mt-1 text-xs whitespace-pre-line text-ink-soft">{{ a.note }}</p>
            </div>
          </div>
          <div v-if="a.can_edit && finishing !== a.id" class="mt-2 flex items-center gap-1 ps-6">
            <button
              type="button"
              class="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-xs font-medium hover:bg-success-soft hover:text-success"
              @click="startFinish(a)"
            >
              <Check class="size-3.5" />{{ t('chatter.mark_done') }}
            </button>
            <button
              type="button"
              class="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-ink-soft hover:bg-surface-muted"
              @click="editing = a.id"
            >
              <Pencil class="size-3.5" />{{ t('common.edit') }}
            </button>
            <button
              type="button"
              class="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-ink-soft hover:bg-danger-soft hover:text-danger"
              @click="cancelActivity(a)"
            >
              <X class="size-3.5" />{{ t('common.cancel') }}
            </button>
          </div>
          <div v-if="finishing === a.id" class="mt-2 grid gap-2 ps-6">
            <input
              v-model="feedback"
              maxlength="2000"
              :placeholder="t('chatter.feedback_placeholder')"
              class="h-8 min-w-0 rounded-md border border-line px-2.5 text-sm focus:border-primary focus:outline-none"
              @keydown.enter.prevent="markDone(a)"
            />
            <div class="flex justify-end gap-1.5">
              <AppButton size="sm" @click="finishing = null">{{ t('common.cancel') }}</AppButton>
              <AppButton size="sm" variant="primary" :icon="Check" @click="markDone(a)">{{ t('chatter.done') }}</AppButton>
            </div>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>
