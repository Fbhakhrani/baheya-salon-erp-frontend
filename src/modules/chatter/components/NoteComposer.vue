<script setup lang="ts">
import { Paperclip, X } from 'lucide-vue-next'
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { validationErrors } from '@/app/http'
import MentionBox from '../MentionBox.vue'
import { chatterApi, type Person } from '../api'

/** Logging a note on a record: the text with its mentions, and up to ten files. */
const props = defineProps<{ type: string; id: string }>()
const emit = defineEmits<{ posted: []; cancel: [] }>()

const { t } = useI18n()
const text = ref('')
const mentions = ref<Person[]>([])
const files = ref<File[]>([])
const posting = ref(false)
const error = ref('')
const picker = useTemplateRef<HTMLInputElement>('picker')

function choose(e: Event): void {
  const input = e.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  input.value = ''
  files.value = [...files.value, ...picked].slice(0, 10)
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
    emit('posted')
  } catch (e) {
    const invalid = validationErrors(e)
    if (!invalid) throw e
    error.value = Object.values(invalid.errors)[0]?.[0] ?? ''
  } finally {
    posting.value = false
  }
}
</script>

<template>
  <div class="grid gap-2 border-b border-line bg-surface-muted/40 p-3">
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
      <AppButton size="sm" @click="emit('cancel')">{{ t('common.cancel') }}</AppButton>
      <AppButton size="sm" variant="primary" :loading="posting" :disabled="!text.trim() && files.length === 0" @click="post">{{
        t('chatter.post')
      }}</AppButton>
    </div>
    <p class="text-[11px] text-muted">{{ t('chatter.mention_hint') }}</p>
  </div>
</template>
