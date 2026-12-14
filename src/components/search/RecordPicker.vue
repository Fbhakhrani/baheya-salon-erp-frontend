<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { X } from 'lucide-vue-next'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { pick } from './query'
import type { Localized } from './types'

/** Picks one or more related records by typing part of their name. */
const ids = defineModel<string[]>('ids', { default: () => [] })
const labels = defineModel<Localized[]>('labels', { default: () => [] })
const props = defineProps<{ lookup: (term: string) => Promise<{ id: string; label: Localized }[]> }>()

const { t, locale } = useI18n()
const term = ref('')
const results = ref<{ id: string; label: Localized }[]>([])
const open = ref(false)

watchDebounced(
  term,
  async (value) => {
    results.value = await props.lookup(value)
    open.value = true
  },
  { debounce: 200 },
)

async function focus(): Promise<void> {
  results.value = await props.lookup(term.value)
  open.value = true
}

function add(record: { id: string; label: Localized }): void {
  if (!ids.value.includes(record.id)) {
    ids.value = [...ids.value, record.id]
    labels.value = [...labels.value, record.label]
  }
  term.value = ''
  open.value = false
}

function remove(index: number): void {
  ids.value = ids.value.filter((_, i) => i !== index)
  labels.value = labels.value.filter((_, i) => i !== index)
}
</script>

<template>
  <div class="relative">
    <div class="flex min-h-10 flex-wrap items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 focus-within:border-primary">
      <span
        v-for="(label, index) in labels"
        :key="ids[index]"
        class="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-xs"
      >
        {{ pick(label, locale) }}
        <button type="button" :aria-label="t('search.remove_facet')" @click="remove(index)"><X class="size-3" /></button>
      </span>
      <input
        v-model="term"
        class="h-7 min-w-24 flex-1 bg-transparent text-sm focus:outline-none"
        :placeholder="t('search.type_to_find')"
        @focus="focus"
        @blur="open = false"
      />
    </div>
    <ul
      v-if="open && results.length"
      class="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
    >
      <li v-for="record in results" :key="record.id">
        <button type="button" class="menu-item" @mousedown.prevent="add(record)">{{ pick(record.label, locale) }}</button>
      </li>
    </ul>
  </div>
</template>
