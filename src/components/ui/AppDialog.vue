<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

const open = defineModel<boolean>('open', { default: false })
defineProps<{ title: string; size?: 'md' | 'lg' }>()

const { t } = useI18n()

onKeyStroke('Escape', () => {
  if (open.value) open.value = false
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[10vh]"
      @mousedown.self="open = false"
    >
      <section
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        class="w-full rounded-(--radius-card) bg-surface shadow-xl"
        :class="size === 'lg' ? 'max-w-3xl' : 'max-w-lg'"
      >
        <header class="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 class="text-base font-semibold">{{ title }}</h2>
          <button
            type="button"
            class="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-muted"
            :aria-label="t('common.close')"
            @click="open = false"
          >
            <X class="size-4" />
          </button>
        </header>
        <div class="p-5"><slot /></div>
        <footer v-if="$slots.footer" class="flex justify-end gap-2 border-t border-line px-5 py-4"><slot name="footer" /></footer>
      </section>
    </div>
  </Teleport>
</template>
