<script setup lang="ts">
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  FileText,
  History,
  Mail,
  MessageSquare,
  Paperclip,
  Pencil,
  Phone,
  Trash2,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-vue-next'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { validationErrors } from '@/app/http'
import ActivityForm from './ActivityForm.vue'
import MentionBox from './MentionBox.vue'
import {
  chatterApi,
  fileSize,
  type Activity,
  type ActivityType,
  type ChatterFeed,
  type ChatterFile,
  type ChatterItem,
  type Person,
} from './api'

/** Odoo-style chatter of one record: notes, documents, planned activities and the change history. */
const props = defineProps<{ type: string; id: string; compact?: boolean }>()

const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()

const feed = ref<ChatterFeed | null>(null)
const loading = ref(false)
const mode = ref<'none' | 'note' | 'activity'>('none')
const filter = ref<'all' | 'notes' | 'changes' | 'files'>('all')
const showFiles = ref(false)
const editing = ref<string | null>(null)
const finishing = ref<string | null>(null)
const feedback = ref('')

const text = ref('')
const mentions = ref<Person[]>([])
const files = ref<File[]>([])
const posting = ref(false)
const error = ref('')
const picker = useTemplateRef<HTMLInputElement>('picker')
const quickPicker = useTemplateRef<HTMLInputElement>('quickPicker')

const ICONS: Record<ActivityType, LucideIcon> = {
  todo: CheckCircle2,
  call: Phone,
  meeting: Users,
  email: Mail,
  document: FileText,
  follow_up: CalendarClock,
}

async function load(): Promise<void> {
  loading.value = true
  try {
    feed.value = await chatterApi.feed(props.type, props.id)
  } catch {
    feed.value = null
  } finally {
    loading.value = false
  }
}

watch(() => [props.type, props.id], load, { immediate: true })

const items = computed(() =>
  (feed.value?.items ?? []).filter((i) => {
    if (filter.value === 'notes') return ['note', 'activity_done', 'activity_cancelled'].includes(i.kind)
    if (filter.value === 'changes') return i.kind === 'change'
    if (filter.value === 'files') return (i.attachments?.length ?? 0) > 0
    return true
  }),
)

/** The timeline in days: "Today", "Yesterday", "12 Dec 2026". */
const days = computed(() => {
  const groups: { label: string; items: ChatterItem[] }[] = []
  for (const item of items.value) {
    const label = dayLabel(item.at)
    const last = groups.at(-1)
    if (last?.label === label) last.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
})

function ymd(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function dayLabel(at: string | null): string {
  if (!at) return '—'
  const d = new Date(at)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (ymd(d) === ymd(today)) return t('chatter.today')
  if (ymd(d) === ymd(yesterday)) return t('chatter.yesterday')
  return format.date(at)
}

function time(at: string | null): string {
  if (!at) return ''
  return new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: 'numeric', minute: '2-digit' }).format(
    new Date(at),
  )
}

function full(at: string | null): string {
  return at ? `${format.date(at)} ${time(at)}` : ''
}

function initials(name: string | null | undefined): string {
  return (name ?? '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

/** The note split around its mentions, so they can be shown highlighted. */
function segments(item: ChatterItem): { text: string; mention: boolean }[] {
  const body = item.body ?? ''
  const names = (item.mentions ?? []).map((m) => `@${m.name}`).filter((n) => body.includes(n))
  if (names.length === 0) return [{ text: body, mention: false }]
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return body
    .split(new RegExp(`(${escaped.join('|')})`))
    .filter((s) => s !== '')
    .map((s) => ({ text: s, mention: names.includes(s) }))
}

function due(activity: { due_on: string }): { label: string; tone: string } {
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const days = Math.round((new Date(activity.due_on).getTime() - new Date(todayKey).getTime()) / 86_400_000)
  if (days < 0) return { label: t('chatter.overdue_days', { n: -days }, -days), tone: 'text-danger' }
  if (days === 0) return { label: t('chatter.today'), tone: 'text-warning' }
  if (days === 1) return { label: t('chatter.tomorrow'), tone: 'text-success' }
  return { label: t('chatter.due_in', { n: days }, days), tone: 'text-success' }
}

function choose(e: Event, quick = false): void {
  const input = e.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  input.value = ''
  if (picked.length === 0) return
  if (quick) void upload(picked)
  else files.value = [...files.value, ...picked].slice(0, 10)
}

async function upload(picked: File[]): Promise<void> {
  posting.value = true
  try {
    await chatterApi.attach(props.type, props.id, picked)
    toast.success(t('chatter.attached', { n: picked.length }, picked.length))
    await load()
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? t('chatter.upload_failed')) : t('chatter.upload_failed'))
  } finally {
    posting.value = false
  }
}

async function post(): Promise<void> {
  error.value = ''
  posting.value = true
  try {
    const kept = mentions.value.filter((m) => text.value.includes(`@${m.name}`)).map((m) => m.id)
    await chatterApi.note(props.type, props.id, text.value, files.value, kept)
    text.value = ''
    mentions.value = []
    files.value = []
    mode.value = 'none'
    await load()
  } catch (e) {
    const invalid = validationErrors(e)
    if (!invalid) throw e
    error.value = Object.values(invalid.errors)[0]?.[0] ?? ''
  } finally {
    posting.value = false
  }
}

async function removeNote(item: ChatterItem): Promise<void> {
  if (!confirm(t('chatter.delete_note_confirm'))) return
  await chatterApi.removeNote(item.id)
  await load()
}

async function removeFile(file: ChatterFile): Promise<void> {
  if (!confirm(t('chatter.delete_file_confirm', { name: file.name }))) return
  await chatterApi.removeFile(file.id)
  await load()
}

async function markDone(activity: Activity): Promise<void> {
  await chatterApi.done(activity.id, feedback.value)
  finishing.value = null
  feedback.value = ''
  toast.success(t('chatter.done_toast'))
  await load()
}

async function cancelActivity(activity: Activity): Promise<void> {
  if (!confirm(t('chatter.cancel_activity_confirm', { summary: activity.summary }))) return
  await chatterApi.cancel(activity.id)
  await load()
}

async function saved(): Promise<void> {
  mode.value = 'none'
  editing.value = null
  await load()
}

function toggle(next: 'note' | 'activity'): void {
  mode.value = mode.value === next ? 'none' : next
}

function startFinish(activity: Activity): void {
  finishing.value = activity.id
  feedback.value = ''
}

defineExpose({ reload: load })
</script>

<template>
  <section class="rounded-(--radius-card) border border-line bg-surface" :class="compact ? '' : 'mt-8'" :aria-label="t('chatter.title')">
    <header class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
      <h2 class="me-auto flex items-center gap-2 text-sm font-semibold">
        <History class="size-4 text-muted" />
        {{ t('chatter.title') }}
      </h2>
      <AppButton size="sm" :variant="mode === 'note' ? 'primary' : 'secondary'" :icon="MessageSquare" @click="toggle('note')">{{
        t('chatter.log_note')
      }}</AppButton>
      <AppButton size="sm" :variant="mode === 'activity' ? 'primary' : 'secondary'" :icon="CalendarClock" @click="toggle('activity')">{{
        t('chatter.schedule_activity')
      }}</AppButton>
      <AppButton size="sm" :icon="Paperclip" :loading="posting && mode !== 'note'" @click="quickPicker?.click()">{{
        t('chatter.attach')
      }}</AppButton>
      <input ref="quickPicker" type="file" multiple class="hidden" @change="choose($event, true)" />
    </header>

    <div class="space-y-4 p-4">
      <!-- Log a note -->
      <div v-if="mode === 'note'" class="grid gap-2">
        <MentionBox v-model="text" v-model:mentions="mentions" />
        <div v-if="files.length" class="flex flex-wrap gap-1.5">
          <span v-for="(f, i) in files" :key="i" class="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-xs">
            <Paperclip class="size-3" />{{ f.name }}
            <button type="button" class="text-muted hover:text-danger" :aria-label="t('common.remove')" @click="files.splice(i, 1)">
              <X class="size-3" />
            </button>
          </span>
        </div>
        <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
        <div class="flex items-center justify-between gap-2">
          <button type="button" class="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink" @click="picker?.click()">
            <Paperclip class="size-4" />{{ t('chatter.add_files') }}
          </button>
          <input ref="picker" type="file" multiple class="hidden" @change="choose($event)" />
          <p class="hidden text-xs text-muted sm:block">{{ t('chatter.mention_hint') }}</p>
          <AppButton size="sm" variant="primary" :loading="posting" :disabled="!text.trim() && files.length === 0" @click="post">{{
            t('chatter.post')
          }}</AppButton>
        </div>
      </div>

      <ActivityForm v-if="mode === 'activity'" :id="id" :type="type" @saved="saved" @cancel="mode = 'none'" />

      <!-- Planned activities -->
      <div v-if="feed?.activities.length">
        <h3 class="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{{ t('chatter.planned') }}</h3>
        <ul class="divide-y divide-line rounded-lg border border-line">
          <li v-for="a in feed.activities" :key="a.id" class="px-3 py-2.5">
            <ActivityForm v-if="editing === a.id" :id="id" :type="type" :activity="a" @saved="saved" @cancel="editing = null" />
            <template v-else>
              <div class="flex flex-wrap items-start gap-3">
                <component :is="ICONS[a.type]" class="mt-0.5 size-4 shrink-0 text-muted" />
                <div class="min-w-0 flex-1">
                  <p class="text-sm">
                    <span class="font-medium" :class="due(a).tone">{{ due(a).label }}</span>
                    <span class="text-muted"> · {{ t(`chatter.types.${a.type}`) }} · </span>
                    <span class="font-medium">{{ a.summary }}</span>
                  </p>
                  <p class="text-xs text-muted">
                    {{ t('chatter.for_person', { name: a.assignee.name }) }} · {{ format.date(a.due_on) }}
                    <template v-if="a.creator"> · {{ t('chatter.by_person', { name: a.creator.name }) }}</template>
                  </p>
                  <p v-if="a.note" class="mt-1 text-sm whitespace-pre-line text-ink-soft">{{ a.note }}</p>
                </div>
                <div v-if="a.can_edit" class="flex items-center gap-1">
                  <AppButton size="sm" :icon="Check" @click="startFinish(a)">{{ t('chatter.mark_done') }}</AppButton>
                  <button
                    type="button"
                    class="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-muted"
                    :aria-label="t('common.edit')"
                    @click="editing = a.id"
                  >
                    <Pencil class="size-4" />
                  </button>
                  <button
                    type="button"
                    class="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                    :aria-label="t('chatter.cancel_activity')"
                    @click="cancelActivity(a)"
                  >
                    <X class="size-4" />
                  </button>
                </div>
              </div>
              <div v-if="finishing === a.id" class="mt-2 flex flex-wrap gap-2 ps-7">
                <input
                  v-model="feedback"
                  maxlength="2000"
                  :placeholder="t('chatter.feedback_placeholder')"
                  class="h-9 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm focus:border-primary focus:outline-none"
                  @keydown.enter.prevent="markDone(a)"
                />
                <AppButton size="sm" variant="primary" @click="markDone(a)">{{ t('chatter.done') }}</AppButton>
                <AppButton size="sm" @click="finishing = null">{{ t('common.cancel') }}</AppButton>
              </div>
            </template>
          </li>
        </ul>
      </div>

      <!-- Documents -->
      <div v-if="feed?.attachments.length">
        <button
          type="button"
          class="flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"
          @click="showFiles = !showFiles"
        >
          <Paperclip class="size-4" />{{ t('chatter.documents', { n: feed.attachments.length }) }}
          <ArrowRight class="size-3.5 transition-transform rtl:rotate-180" :class="showFiles ? 'rotate-90 rtl:rotate-90' : ''" />
        </button>
        <ul v-if="showFiles" class="mt-2 grid gap-2 sm:grid-cols-2">
          <li v-for="f in feed.attachments" :key="f.id" class="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
            <FileText class="size-4 shrink-0 text-muted" />
            <button type="button" class="min-w-0 flex-1 text-start" @click="chatterApi.download(f)">
              <span class="block truncate text-sm text-info hover:underline">{{ f.name }}</span>
              <span class="block text-xs text-muted">{{ fileSize(f.size) }} · {{ f.user }} · {{ format.date(f.at) }}</span>
            </button>
            <button
              v-if="f.can_delete"
              type="button"
              class="grid size-7 place-items-center rounded text-muted hover:text-danger"
              :aria-label="t('common.remove')"
              @click="removeFile(f)"
            >
              <Trash2 class="size-3.5" />
            </button>
          </li>
        </ul>
      </div>

      <!-- Timeline -->
      <div class="flex flex-wrap gap-1 border-b border-line pb-2">
        <button
          v-for="f in ['all', 'notes', 'changes', 'files'] as const"
          :key="f"
          type="button"
          class="rounded-full px-3 py-1 text-xs font-medium"
          :class="filter === f ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted'"
          @click="filter = f"
        >
          {{ t(`chatter.filters.${f}`) }}
        </button>
      </div>

      <p v-if="loading && !feed" class="py-6 text-center text-sm text-muted">{{ t('common.loading') }}</p>
      <p v-else-if="!days.length" class="py-6 text-center text-sm text-muted">{{ t('chatter.empty') }}</p>

      <div v-for="group in days" :key="group.label">
        <p class="my-3 flex items-center gap-3 text-xs font-medium text-muted">
          <span class="h-px flex-1 bg-line" />{{ group.label }}<span class="h-px flex-1 bg-line" />
        </p>
        <ol class="space-y-4">
          <li v-for="item in group.items" :key="item.kind + item.id" class="flex gap-3">
            <span
              class="grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold"
              :class="item.kind === 'change' ? 'bg-surface-muted text-muted' : 'bg-info-soft text-info'"
              >{{ item.user ? initials(item.user.name) : '⚙' }}</span
            >
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span class="font-medium">{{ item.user?.name ?? t('chatter.system') }}</span>
                <span class="text-xs text-muted" :title="full(item.at)">{{ time(item.at) }}</span>
                <button
                  v-if="item.can_delete"
                  type="button"
                  class="ms-auto text-muted hover:text-danger"
                  :aria-label="t('chatter.delete_note')"
                  @click="removeNote(item)"
                >
                  <Trash2 class="size-3.5" />
                </button>
              </p>

              <!-- A change to the record or to one shown alongside it -->
              <template v-if="item.kind === 'change'">
                <p class="text-sm text-ink-soft">
                  <template v-if="item.subject">
                    {{ t(`chatter.child_${item.event}`, { label: item.subject.label }) }}
                    <span v-if="item.subject.name" class="font-medium text-ink">{{ item.subject.name }}</span>
                  </template>
                  <template v-else-if="item.event !== 'updated'">{{
                    t(`chatter.record_${item.event}`, { label: feed?.record.label })
                  }}</template>
                </p>
                <ul v-if="item.changes?.length" class="mt-1 space-y-0.5 text-sm">
                  <li v-for="c in item.changes" :key="c.field" class="flex flex-wrap items-center gap-x-1.5">
                    <span class="text-muted">{{ c.label }}:</span>
                    <span v-if="c.old !== null" class="text-muted line-through decoration-subtle">{{ c.old }}</span>
                    <ArrowRight v-if="c.old !== null" class="size-3 text-subtle rtl:rotate-180" />
                    <span class="font-medium" :class="c.new === null ? 'text-muted italic' : ''">{{
                      c.new ?? t('chatter.empty_value')
                    }}</span>
                  </li>
                </ul>
              </template>

              <template v-else-if="item.kind === 'activity_done' || item.kind === 'activity_cancelled'">
                <p class="flex items-center gap-1.5 text-sm">
                  <CheckCircle2 v-if="item.kind === 'activity_done'" class="size-4 text-success" />
                  <XCircle v-else class="size-4 text-muted" />
                  <span>{{ t(`chatter.${item.kind}`, { type: item.meta ? t(`chatter.types.${item.meta.type}`) : '' }) }}:</span>
                  <span class="font-medium">{{ item.meta?.summary }}</span>
                </p>
                <p v-if="item.meta?.note" class="mt-0.5 text-sm whitespace-pre-line text-muted">{{ item.meta.note }}</p>
                <p v-if="item.body" class="mt-1 border-s-2 border-line ps-2 text-sm whitespace-pre-line">{{ item.body }}</p>
              </template>

              <template v-else>
                <p v-if="item.kind === 'file'" class="text-sm text-ink-soft">{{ t('chatter.attached_files') }}</p>
                <p v-if="item.body" class="mt-0.5 rounded-lg bg-surface-muted px-3 py-2 text-sm break-words whitespace-pre-line">
                  <template v-for="(s, i) in segments(item)" :key="i">
                    <span v-if="s.mention" class="font-medium text-info">{{ s.text }}</span>
                    <template v-else>{{ s.text }}</template>
                  </template>
                </p>
              </template>

              <div v-if="item.attachments?.length" class="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  v-for="f in item.attachments"
                  :key="f.id"
                  type="button"
                  class="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs hover:bg-surface-muted"
                  @click="chatterApi.download(f)"
                >
                  <Paperclip class="size-3 shrink-0" />
                  <span class="truncate">{{ f.name }}</span>
                  <span class="text-muted">{{ fileSize(f.size) }}</span>
                </button>
              </div>
            </div>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>
