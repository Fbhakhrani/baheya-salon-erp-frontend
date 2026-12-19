<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { ArrowRight, CheckCircle2, History, Paperclip, Trash2, XCircle } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { chatterApi, fileSize, openPreview, type ChatterFile, type ChatterItem } from '../api'
import { initials, segments } from '../chatterText'
import { useChatterDates } from '../useChatterDates'

/** The history of a record, in days: notes, finished activities, files and every change. */
const props = defineProps<{
  items: ChatterItem[]
  /** Every file of the record, to page through in the preview. */
  files: ChatterFile[]
  /** What the record is called ("Invoice"), for "Invoice created". */
  label?: string
  /** Nothing has loaded yet. */
  loading: boolean
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const { dayLabel, time, full } = useChatterDates()
const filter = ref<'all' | 'notes' | 'changes' | 'files'>('all')

const shown = computed(() =>
  props.items.filter((i) => {
    if (filter.value === 'notes') return ['note', 'activity_done', 'activity_cancelled'].includes(i.kind)
    if (filter.value === 'changes') return i.kind === 'change'
    if (filter.value === 'files') return (i.attachments?.length ?? 0) > 0
    return true
  }),
)

/** The timeline in days: "Today", "Yesterday", "12 Dec 2026". */
const days = computed(() => {
  const groups: { label: string; items: ChatterItem[] }[] = []
  for (const item of shown.value) {
    const label = dayLabel(item.at)
    const last = groups.at(-1)
    if (last?.label === label) last.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
})

async function removeNote(item: ChatterItem): Promise<void> {
  if (!(await ask.confirm(t('chatter.delete_note_confirm')))) return
  await chatterApi.removeNote(item.id)
  emit('changed')
}
</script>

<template>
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

    <p v-if="loading" class="py-8 text-center text-sm text-muted">{{ t('common.loading') }}</p>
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
                <template v-else>{{ t(`chatter.record_${item.event}`, { label: label }) }}</template>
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
                @click="openPreview(f, files)"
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
</template>
