<script setup lang="ts">
import { CalendarClock, History, MessageSquare, PanelBottom, PanelRight, Paperclip } from 'lucide-vue-next'
import { useDebounceFn } from '@vueuse/core'
import { ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@/composables/useToast'
import { validationErrors, writes } from '@/app/http'
import ActivityForm from './ActivityForm.vue'
import ChatterDocuments from './components/ChatterDocuments.vue'
import ChatterTimeline from './components/ChatterTimeline.vue'
import NoteComposer from './components/NoteComposer.vue'
import PlannedActivities from './components/PlannedActivities.vue'
import { chatterApi, type ChatterFeed } from './api'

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

const { t } = useI18n()
const toast = useToast()

const feed = ref<ChatterFeed | null>(null)
const loading = ref(false)
const mode = ref<'none' | 'note' | 'activity'>('none')
const showFiles = ref(false)
const posting = ref(false)
const quickPicker = useTemplateRef<HTMLInputElement>('quickPicker')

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

/** Files attached straight from the header, without a note. */
async function attach(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  input.value = ''
  if (picked.length === 0) return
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

async function saved(): Promise<void> {
  mode.value = 'none'
  await load()
}

function toggle(next: 'note' | 'activity'): void {
  mode.value = mode.value === next ? 'none' : next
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
        <input ref="quickPicker" type="file" multiple class="hidden" @change="attach" />
      </nav>
    </header>

    <div class="min-h-0 flex-1" :class="side ? 'overflow-y-auto' : ''">
      <NoteComposer v-if="mode === 'note'" :id="id" :type="type" @posted="saved" @cancel="mode = 'none'" />

      <div v-if="mode === 'activity'" class="border-b border-line p-3">
        <ActivityForm :id="id" :type="type" @saved="saved" @cancel="mode = 'none'" />
      </div>

      <ChatterDocuments v-if="showFiles" :files="feed?.attachments ?? []" :side="side" @changed="load" />

      <PlannedActivities v-if="feed?.activities.length" :id="id" :type="type" :activities="feed.activities" @changed="load" />

      <ChatterTimeline
        :items="feed?.items ?? []"
        :files="feed?.attachments ?? []"
        :label="feed?.record.label"
        :loading="loading && !feed"
        @changed="load"
      />
    </div>
  </section>
</template>
