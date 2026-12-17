<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import RecordChatter from './RecordChatter.vue'
import { chatterPanel } from './api'

/** The chatter of a record without a page of its own (a booking, a leave request…), in a side panel. */
const { t } = useI18n()

onKeyStroke('Escape', () => {
  if (chatterPanel.open) chatterPanel.open = false
})
</script>

<template>
  <Teleport to="body">
    <div v-if="chatterPanel.open" class="fixed inset-0 z-[60] flex justify-end bg-ink/30" @mousedown.self="chatterPanel.open = false">
      <aside
        class="flex h-full w-full max-w-xl flex-col bg-canvas shadow-2xl"
        role="dialog"
        aria-modal="true"
        :aria-label="t('chatter.title')"
      >
        <header class="flex items-center justify-between border-b border-line bg-surface px-4 py-3">
          <p class="truncate text-sm font-semibold">{{ chatterPanel.title || t('chatter.title') }}</p>
          <button
            type="button"
            class="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-muted"
            :aria-label="t('common.close')"
            @click="chatterPanel.open = false"
          >
            <X class="size-4" />
          </button>
        </header>
        <div class="flex-1 overflow-y-auto p-4">
          <RecordChatter :id="chatterPanel.id" :key="chatterPanel.type + chatterPanel.id" :type="chatterPanel.type" compact />
        </div>
      </aside>
    </div>
  </Teleport>
</template>
