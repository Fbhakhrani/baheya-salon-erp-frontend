<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { Check, ChevronDown, Search } from 'lucide-vue-next'
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { shiftName, shiftTimes } from '@/modules/staff/shifts'
import type { StaffShift } from '@/types/api'

/** Picks a shift from a list that can be long: searchable by name or time, keyboard friendly. */
const model = defineModel<string | null>({ required: true })
const props = defineProps<{ shifts: StaffShift[]; disabled?: boolean; error?: string; placeholder?: string }>()

const { t, locale } = useI18n()
const open = ref(false)
const query = ref('')
const highlighted = ref(0)
const root = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)

const selected = computed(() => props.shifts.find((s) => s.id === model.value) ?? null)
const found = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  // The chosen one stays even if no longer active.
  return props.shifts
    .filter((s) => s.is_active || s.id === model.value)
    .filter((s) => {
      const text = `${s.name_en} ${s.name_ar ?? ''} ${s.code} ${shiftTimes(s, t)}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
})

async function toggle(): Promise<void> {
  if (props.disabled) return
  open.value = !open.value
  if (!open.value) return
  query.value = ''
  highlighted.value = Math.max(
    0,
    found.value.findIndex((s) => s.id === model.value),
  )
  await nextTick()
  input.value?.focus()
}

function choose(s: StaffShift): void {
  model.value = s.id
  open.value = false
}

function onKeydown(e: KeyboardEvent): void {
  const n = found.value.length
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (n) highlighted.value = (highlighted.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const s = found.value[highlighted.value]
    if (s) choose(s)
  } else if (e.key === 'Escape') {
    open.value = false
  }
}

onClickOutside(root, () => (open.value = false))
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      :disabled="disabled"
      aria-haspopup="listbox"
      :aria-expanded="open"
      class="flex h-10 w-full items-center gap-2 rounded-lg border bg-surface px-3 text-start text-sm disabled:opacity-60"
      :class="error ? 'border-danger' : open ? 'border-primary' : 'border-line hover:border-line-strong'"
      @click="toggle"
    >
      <span v-if="selected" class="size-2.5 shrink-0 rounded-full" :style="{ background: selected.color ?? 'var(--color-primary)' }" />
      <span class="min-w-0 flex-1 truncate" :class="selected ? 'text-ink' : 'text-subtle'">
        {{ selected ? shiftName(selected, locale) : (placeholder ?? t('staff_shifts.choose')) }}
      </span>
      <span v-if="selected" class="shrink-0 text-xs text-muted" dir="ltr">{{ shiftTimes(selected, t) }}</span>
      <ChevronDown class="size-4 shrink-0 text-muted" />
    </button>
    <p v-if="error" class="mt-1 text-xs text-danger" role="alert">{{ error }}</p>

    <div v-if="open" class="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
      <div class="relative border-b border-line p-2">
        <Search class="pointer-events-none absolute start-4.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          ref="input"
          v-model="query"
          type="search"
          role="combobox"
          :aria-expanded="open"
          :aria-label="t('staff_shifts.search')"
          :placeholder="t('staff_shifts.search')"
          class="h-9 w-full rounded-lg border border-line ps-8 pe-3 text-sm focus:border-primary focus:outline-none"
          @keydown="onKeydown"
          @input="highlighted = 0"
        />
      </div>
      <ul role="listbox" class="max-h-72 overflow-y-auto py-1">
        <li
          v-for="(s, i) in found"
          :key="s.id"
          role="option"
          :aria-selected="s.id === model"
          class="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm"
          :class="i === highlighted ? 'bg-surface-muted' : ''"
          @mousedown.prevent="choose(s)"
          @mouseenter="highlighted = i"
        >
          <Check class="size-4 shrink-0" :class="s.id === model ? 'text-primary' : 'invisible'" />
          <span class="size-2.5 shrink-0 rounded-full" :style="{ background: s.color ?? 'var(--color-line-strong)' }" />
          <span class="min-w-0 flex-1 truncate text-ink">{{ shiftName(s, locale) }}</span>
          <span class="shrink-0 text-xs text-muted" dir="ltr">{{ shiftTimes(s, t) }}</span>
        </li>
        <li v-if="!found.length" class="px-3 py-4 text-center text-sm text-muted">{{ t('common.no_results') }}</li>
      </ul>
    </div>
  </div>
</template>
