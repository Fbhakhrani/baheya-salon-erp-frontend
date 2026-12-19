<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  FileText,
  ChevronDown,
  Download,
  History,
  Mail,
  MessageSquare,
  PanelBottom,
  PanelRight,
  Paperclip,
  Pencil,
  Phone,
  Trash2,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-vue-next'
import { useDebounceFn } from '@vueuse/core'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { validationErrors, writes } from '@/app/http'
import ActivityForm from './ActivityForm.vue'
import MentionBox from './MentionBox.vue'
import {
  chatterApi,
  openPreview,
  fileSize,
  type Activity,
  type ActivityType,
  type ChatterFeed,
  type ChatterFile,
  type ChatterItem,
  type Person,
} from './api'

/** Odoo-style chatter of one record: notes, documents, planned activities and the change history. */
const props = defineProps<{
  type: string
  id: string
  /** Shown in a column beside the record (or a side panel): fills the height and scrolls inside. */
  side?: boolean
  /** The screen is wide enough to choose between beside and below. */
  canDock?: boolean
}>()
const emit = defineEmits<{ placement: [where: 'side' | 'bottom'] }>()

const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()

const feed = ref<ChatterFeed | null>(null)
const loading = ref(false)
const mode = ref<'none' | 'note' | 'activity'>('none')
const filter = ref<'all' | 'notes' | 'changes' | 'files'>('all')
const showFiles = ref(false)
const showPlanned = ref(true)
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
// The record was saved on the page: show the change in its history.
watch(writes, useDebounceFn(load, 400))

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
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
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

function due(activity: { due_on: string }): { label: string; tone: string; border: string } {
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const days = Math.round((new Date(activity.due_on).getTime() - new Date(todayKey).getTime()) / 86_400_000)
  if (days < 0) return { label: t('chatter.overdue_days', { n: -days }, -days), tone: 'text-danger', border: 'border-s-danger' }
  if (days === 0) return { label: t('chatter.today'), tone: 'text-warning', border: 'border-s-warning' }
  if (days === 1) return { label: t('chatter.tomorrow'), tone: 'text-success', border: 'border-s-success' }
  return { label: t('chatter.due_in', { n: days }, days), tone: 'text-success', border: 'border-s-success' }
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
  if (!(await ask.confirm(t('chatter.delete_note_confirm')))) return
  await chatterApi.removeNote(item.id)
  await load()
}

async function removeFile(file: ChatterFile): Promise<void> {
  if (!(await ask.confirm(t('chatter.delete_file_confirm', { name: file.name })))) return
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
  if (!(await ask.confirm(t('chatter.cancel_activity_confirm', { summary: activity.summary })))) return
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
  <section
    class="flex flex-col overflow-hidden rounded-(--radius-card) border border-line bg-surface"
    :class="side ? 'h-full' : ''"
    :aria-label="t('chatter.title')"
  >
    <!-- Title and actions -->
    <header class="shrink-0 border-b border-line">
      <div class="flex items-center gap-2 px-4 pt-3">
        <History class="size-4 text-muted" />
        <h2 class="me-auto text-sm font-semibold">{{ t('chatter.title') }}</h2>
        <button
          type="button"
          class="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-ink-soft hover:bg-surface-muted"
          :class="showFiles ? 'bg-surface-muted text-ink' : ''"
          :title="t('chatter.documents', { n: feed?.attachments.length ?? 0 })"
          @click="showFiles = !showFiles"
        >
          <Paperclip class="size-3.5" />{{ feed?.attachments.length ?? 0 }}
        </button>
        <button
          v-if="canDock"
          type="button"
          class="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
          :title="side ? t('chatter.move_below') : t('chatter.move_beside')"
          :aria-label="side ? t('chatter.move_below') : t('chatter.move_beside')"
          @click="emit('placement', side ? 'bottom' : 'side')"
        >
          <PanelBottom v-if="side" class="size-4" />
          <PanelRight v-else class="size-4" />
        </button>
      </div>
      <nav class="mt-2 flex items-end gap-1 px-3" :aria-label="t('chatter.title')">
        <button
          v-for="m in ['note', 'activity'] as const"
          :key="m"
          type="button"
          class="-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 pb-2 text-sm font-medium"
          :class="mode === m ? 'border-ink text-ink' : 'border-transparent text-ink-soft hover:text-ink'"
          @click="toggle(m)"
        >
          <MessageSquare v-if="m === 'note'" class="size-4" />
          <CalendarClock v-else class="size-4" />
          {{ m === 'note' ? t('chatter.log_note') : t('chatter.activity_short') }}
        </button>
        <button
          type="button"
          class="-mb-px ms-auto inline-flex items-center gap-1.5 border-b-2 border-transparent px-2.5 pb-2 text-sm font-medium text-ink-soft hover:text-ink"
          :disabled="posting"
          @click="quickPicker?.click()"
        >
          <Paperclip class="size-4" />{{ t('chatter.attach') }}
        </button>
        <input ref="quickPicker" type="file" multiple class="hidden" @change="choose($event, true)" />
      </nav>
    </header>

    <div class="min-h-0 flex-1" :class="side ? 'overflow-y-auto' : ''">
      <!-- Log a note -->
      <div v-if="mode === 'note'" class="grid gap-2 border-b border-line bg-surface-muted/40 p-3">
        <MentionBox v-model="text" v-model:mentions="mentions" />
        <div v-if="files.length" class="flex flex-wrap gap-1.5">
          <span
            v-for="(f, i) in files"
            :key="i"
            class="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs"
          >
            <Paperclip class="size-3 shrink-0" /><span class="truncate">{{ f.name }}</span>
            <button type="button" class="text-muted hover:text-danger" :aria-label="t('common.remove')" @click="files.splice(i, 1)">
              <X class="size-3" />
            </button>
          </span>
        </div>
        <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
        <div class="flex items-center gap-2">
          <button type="button" class="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink" @click="picker?.click()">
            <Paperclip class="size-4" />{{ t('chatter.add_files') }}
          </button>
          <input ref="picker" type="file" multiple class="hidden" @change="choose($event)" />
          <span class="ms-auto" />
          <AppButton size="sm" @click="mode = 'none'">{{ t('common.cancel') }}</AppButton>
          <AppButton size="sm" variant="primary" :loading="posting" :disabled="!text.trim() && files.length === 0" @click="post">{{
            t('chatter.post')
          }}</AppButton>
        </div>
        <p class="text-[11px] text-muted">{{ t('chatter.mention_hint') }}</p>
      </div>

      <div v-if="mode === 'activity'" class="border-b border-line p-3">
        <ActivityForm :id="id" :type="type" @saved="saved" @cancel="mode = 'none'" />
      </div>

      <!-- Documents -->
      <div v-if="showFiles" class="border-b border-line p-3">
        <p v-if="!feed?.attachments.length" class="text-sm text-muted">{{ t('chatter.no_documents') }}</p>
        <ul v-else class="grid gap-1.5" :class="side ? '' : 'sm:grid-cols-2 xl:grid-cols-3'">
          <li
            v-for="f in feed.attachments"
            :key="f.id"
            class="group flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 hover:bg-surface-muted/60"
          >
            <span class="grid size-8 shrink-0 place-items-center rounded bg-surface-muted text-[10px] font-semibold text-muted uppercase">{{
              f.name.split('.').pop()?.slice(0, 4)
            }}</span>
            <button type="button" class="min-w-0 flex-1 text-start" @click="openPreview(f, feed?.attachments ?? [f])">
              <span class="block truncate text-sm text-ink hover:underline">{{ f.name }}</span>
              <span class="block truncate text-[11px] text-muted">{{ fileSize(f.size) }} · {{ f.user }} · {{ format.date(f.at) }}</span>
            </button>
            <button
              type="button"
              class="grid size-7 place-items-center rounded text-muted opacity-0 group-hover:opacity-100 hover:text-ink focus:opacity-100"
              :aria-label="t('chatter.download')"
              :title="t('chatter.download')"
              @click="chatterApi.download(f)"
            >
              <Download class="size-3.5" />
            </button>
            <button
              v-if="f.can_delete"
              type="button"
              class="grid size-7 place-items-center rounded text-muted opacity-0 group-hover:opacity-100 hover:text-danger focus:opacity-100"
              :aria-label="t('common.remove')"
              @click="removeFile(f)"
            >
              <Trash2 class="size-3.5" />
            </button>
          </li>
        </ul>
      </div>

      <!-- Planned activities -->
      <div v-if="feed?.activities.length" class="border-b border-line px-4 py-3">
        <button
          type="button"
          class="flex w-full items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase"
          @click="showPlanned = !showPlanned"
        >
          <ChevronDown class="size-3.5 transition-transform" :class="showPlanned ? '' : '-rotate-90 rtl:rotate-90'" />
          {{ t('chatter.planned') }}
          <span class="rounded-full bg-surface-muted px-1.5 text-[11px] text-ink-soft normal-case">{{ feed.activities.length }}</span>
        </button>
        <ul v-if="showPlanned" class="mt-2 space-y-2">
          <li v-for="a in feed.activities" :key="a.id">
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

      <!-- Timeline -->
      <div class="px-4 pt-3 pb-4">
        <div class="flex items-center gap-1">
          <button
            v-for="f in ['all', 'notes', 'changes', 'files'] as const"
            :key="f"
            type="button"
            class="rounded-md px-2 py-1 text-xs font-medium"
            :class="filter === f ? 'bg-surface-muted text-ink' : 'text-muted hover:text-ink'"
            @click="filter = f"
          >
            {{ t(`chatter.filters.${f}`) }}
          </button>
        </div>

        <p v-if="loading && !feed" class="py-8 text-center text-sm text-muted">{{ t('common.loading') }}</p>
        <div v-else-if="!days.length" class="py-10 text-center">
          <History class="mx-auto size-8 text-line-strong" />
          <p class="mt-2 text-sm text-muted">{{ t('chatter.empty') }}</p>
        </div>

        <div v-for="group in days" :key="group.label">
          <p class="mt-4 mb-2 flex items-center gap-3 text-[11px] font-semibold tracking-wide text-subtle uppercase">
            {{ group.label }}<span class="h-px flex-1 bg-line" />
          </p>
          <ol class="relative space-y-3 before:absolute before:inset-y-1 before:start-[13px] before:w-px before:bg-line">
            <li v-for="item in group.items" :key="item.kind + item.id" class="group relative flex gap-3">
              <span
                class="relative z-[1] grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-semibold ring-4 ring-surface"
                :class="item.kind === 'change' ? 'bg-surface-muted text-muted' : 'bg-info-soft text-info'"
                >{{ item.user ? initials(item.user.name) : '·' }}</span
              >
              <div class="min-w-0 flex-1 pt-0.5">
                <p class="flex items-baseline gap-2 text-[13px] leading-tight">
                  <span class="truncate font-semibold">{{ item.user?.name ?? t('chatter.system') }}</span>
                  <span class="shrink-0 text-[11px] text-subtle" :title="full(item.at)">{{ time(item.at) }}</span>
                  <button
                    v-if="item.can_delete"
                    type="button"
                    class="ms-auto text-muted opacity-0 group-hover:opacity-100 hover:text-danger focus:opacity-100"
                    :aria-label="t('chatter.delete_note')"
                    @click="removeNote(item)"
                  >
                    <Trash2 class="size-3.5" />
                  </button>
                </p>

                <!-- A change to the record or to one shown alongside it -->
                <template v-if="item.kind === 'change'">
                  <p v-if="item.subject || item.event !== 'updated'" class="mt-1 text-[13px] text-ink-soft">
                    <template v-if="item.subject">
                      {{ t(`chatter.child_${item.event}`, { label: item.subject.label }) }}
                      <span v-if="item.subject.name" class="font-medium text-ink">{{ item.subject.name }}</span>
                    </template>
                    <template v-else>{{ t(`chatter.record_${item.event}`, { label: feed?.record.label }) }}</template>
                  </p>
                  <ul v-if="item.changes?.length" class="mt-1 space-y-0.5 text-[13px]">
                    <li v-for="c in item.changes" :key="c.field" class="break-words">
                      <span class="text-muted">{{ c.label }}: </span>
                      <template v-if="c.old !== null">
                        <span class="text-muted line-through decoration-subtle">{{ c.old }}</span>
                        <ArrowRight class="mx-1 inline size-3 text-subtle rtl:rotate-180" />
                      </template>
                      <span class="font-medium" :class="c.new === null ? 'text-muted italic' : 'text-ink'">{{
                        c.new ?? t('chatter.empty_value')
                      }}</span>
                    </li>
                  </ul>
                </template>

                <template v-else-if="item.kind === 'activity_done' || item.kind === 'activity_cancelled'">
                  <p class="mt-1 flex items-start gap-1.5 text-[13px]">
                    <CheckCircle2 v-if="item.kind === 'activity_done'" class="mt-0.5 size-3.5 shrink-0 text-success" />
                    <XCircle v-else class="mt-0.5 size-3.5 shrink-0 text-muted" />
                    <span>
                      <span class="text-ink-soft"
                        >{{ t(`chatter.${item.kind}`, { type: item.meta ? t(`chatter.types.${item.meta.type}`) : '' }) }}:
                      </span>
                      <span class="font-medium">{{ item.meta?.summary }}</span>
                    </span>
                  </p>
                  <p v-if="item.meta?.note" class="mt-0.5 text-xs whitespace-pre-line text-muted">{{ item.meta.note }}</p>
                  <p v-if="item.body" class="mt-1 rounded-lg bg-success-soft/50 px-3 py-1.5 text-[13px] whitespace-pre-line">
                    {{ item.body }}
                  </p>
                </template>

                <template v-else>
                  <p v-if="item.kind === 'file'" class="mt-1 text-[13px] text-ink-soft">{{ t('chatter.attached_files') }}</p>
                  <p
                    v-if="item.body"
                    class="mt-1 rounded-lg rounded-ss-none bg-surface-muted px-3 py-2 text-sm break-words whitespace-pre-line"
                  >
                    <template v-for="(s, i) in segments(item)" :key="i">
                      <span v-if="s.mention" class="rounded bg-info-soft px-0.5 font-medium text-info">{{ s.text }}</span>
                      <template v-else>{{ s.text }}</template>
                    </template>
                  </p>
                </template>

                <div v-if="item.attachments?.length" class="mt-1.5 flex flex-wrap gap-1.5">
                  <button
                    v-for="f in item.attachments"
                    :key="f.id"
                    type="button"
                    class="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-xs hover:bg-surface-muted"
                    @click="openPreview(f, feed?.attachments ?? [f])"
                  >
                    <Paperclip class="size-3 shrink-0 text-muted" />
                    <span class="truncate">{{ f.name }}</span>
                    <span class="shrink-0 text-subtle">{{ fileSize(f.size) }}</span>
                  </button>
                </div>
              </div>
            </li>
          </ol>
        </div>
      </div>
    </div>
  </section>
</template>
