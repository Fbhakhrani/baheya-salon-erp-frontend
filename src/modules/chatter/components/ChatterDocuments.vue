<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Download, Trash2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { chatterApi, fileSize, openPreview, type ChatterFile } from '../api'

/** Every document attached to a record, to preview, download or remove. */
defineProps<{ files: ChatterFile[]; side?: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const format = useFormat()

async function remove(file: ChatterFile): Promise<void> {
  if (!(await ask.confirm(t('chatter.delete_file_confirm', { name: file.name })))) return
  await chatterApi.removeFile(file.id)
  emit('changed')
}
</script>

<template>
  <div class="border-b border-line p-3">
    <p v-if="!files.length" class="text-sm text-muted">{{ t('chatter.no_documents') }}</p>
    <ul v-else class="grid gap-1.5" :class="side ? '' : 'sm:grid-cols-2 xl:grid-cols-3'">
      <li
        v-for="f in files"
        :key="f.id"
        class="group flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 hover:bg-surface-muted/60"
      >
        <span class="grid size-8 shrink-0 place-items-center rounded bg-surface-muted text-[10px] font-semibold text-muted uppercase">{{
          f.name.split('.').pop()?.slice(0, 4)
        }}</span>
        <button type="button" class="min-w-0 flex-1 text-start" @click="openPreview(f, files)">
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
          @click="remove(f)"
        >
          <Trash2 class="size-3.5" />
        </button>
      </li>
    </ul>
  </div>
</template>
