<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { chatterApi, type Person } from './api'

/** A note box: typing @ and a name picks a colleague to mention. */
const text = defineModel<string>({ required: true })
const mentions = defineModel<Person[]>('mentions', { required: true })
defineProps<{ placeholder?: string }>()

const { t } = useI18n()
const box = useTemplateRef<HTMLTextAreaElement>('box')
const found = ref<Person[]>([])
const active = ref(0)
let start = -1
let timer: ReturnType<typeof setTimeout> | undefined

// Opening the note box puts the cursor in it.
onMounted(() => box.value?.focus())

function onInput(): void {
  const el = box.value
  if (!el) return
  const before = text.value.slice(0, el.selectionStart)
  const match = /(^|\s)@([^\s@]{0,30})$/.exec(before)
  if (!match) {
    found.value = []
    start = -1
    return
  }
  const query = match[2] ?? ''
  start = before.length - query.length - 1
  clearTimeout(timer)
  timer = setTimeout(() => void search(query), 150)
}

async function search(query: string): Promise<void> {
  found.value = (await chatterApi.users(query)).slice(0, 8)
  active.value = 0
}

function pick(person: Person): void {
  const el = box.value
  if (!el || start < 0) return
  const end = el.selectionStart
  const next = `${text.value.slice(0, start)}@${person.name} ${text.value.slice(end)}`
  const caret = start + person.name.length + 2
  // Write the box at once so the caret lands after the name, before the next key.
  el.value = next
  el.setSelectionRange(caret, caret)
  text.value = next
  if (!mentions.value.some((m) => m.id === person.id)) mentions.value = [...mentions.value, { id: person.id, name: person.name }]
  found.value = []
  start = -1
  el.focus()
}

function onKey(e: KeyboardEvent): void {
  if (found.value.length === 0) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const n = found.value.length
    active.value = (active.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
  } else if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault()
    const person = found.value[active.value]
    if (person) pick(person)
  } else if (e.key === 'Escape') {
    found.value = []
  }
}
</script>

<template>
  <div class="relative">
    <textarea
      ref="box"
      v-model="text"
      rows="3"
      maxlength="5000"
      :placeholder="placeholder ?? t('chatter.note_placeholder')"
      class="w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
      @input="onInput"
      @keydown="onKey"
    />
    <ul
      v-if="found.length"
      class="absolute start-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-lg border border-line bg-surface shadow-lg"
      role="listbox"
    >
      <li v-for="(p, i) in found" :key="p.id">
        <button
          type="button"
          class="flex w-full items-center gap-2 px-3 py-2 text-start text-sm"
          :class="i === active ? 'bg-surface-muted' : 'hover:bg-surface-muted'"
          @mousedown.prevent="pick(p)"
        >
          <span class="grid size-6 place-items-center rounded-full bg-primary-soft text-[10px] font-semibold text-primary">{{
            p.name.slice(0, 2).toUpperCase()
          }}</span>
          {{ p.name }}
        </button>
      </li>
    </ul>
  </div>
</template>
