<script lang="ts">
/** Dialogs open now, in the order they opened: the last is on top and is the one Escape closes. */
const stack: symbol[] = []
</script>

<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { X } from 'lucide-vue-next'
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const open = defineModel<boolean>('open', { default: false })
defineProps<{ title: string; size?: 'md' | 'lg' }>()

const { t } = useI18n()

// A dialog opened over another (a question asked while a form is open) shows above it.
const id = Symbol('dialog')
const layer = ref(0)
watch(
  open,
  (isOpen) => {
    const at = stack.indexOf(id)
    if (at >= 0) stack.splice(at, 1)
    if (isOpen) stack.push(id)
    layer.value = isOpen ? stack.length : 0
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  const at = stack.indexOf(id)
  if (at >= 0) stack.splice(at, 1)
})

onKeyStroke('Escape', () => {
  if (open.value && stack[stack.length - 1] === id) open.value = false
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[10vh]"
      :style="layer > 1 ? { zIndex: 50 + layer } : undefined"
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
