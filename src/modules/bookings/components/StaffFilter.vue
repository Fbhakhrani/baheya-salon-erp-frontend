<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { ChevronDown, Search, X } from 'lucide-vue-next'
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'

/** One staff member to filter by, found by typing: works with a thousand of them. */
interface Person {
  id: string
  code?: string | null
  name_en: string
  name_ar: string | null
  color?: string | null
}
const model = defineModel<string | null>({ default: null })
const props = defineProps<{ staff: Person[]; loading?: boolean }>()
const emit = defineEmits<{ open: [] }>()
const { t, locale } = useI18n()

const open = ref(false)
const query = ref('')
const root = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
onClickOutside(root, () => (open.value = false))

const local = (p: Person) => (locale.value === 'ar' && p.name_ar) || p.name_en
const chosen = computed(() => props.staff.find((p) => p.id === model.value) ?? null)
const LIMIT = 60
const found = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return props.staff.filter((p) => {
    const text = `${p.name_en} ${p.name_ar ?? ''} ${p.code ?? ''}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
})

async function toggle(): Promise<void> {
  open.value = !open.value
  if (open.value) {
    emit('open')
    query.value = ''
    await nextTick()
    input.value?.focus()
  }
}
function pick(id: string | null): void {
  model.value = id
  open.value = false
}
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="flex h-10 max-w-60 min-w-44 items-center gap-2 rounded-lg border border-line bg-surface ps-3 pe-2 text-sm"
      :class="chosen ? 'text-ink' : 'text-muted'"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span v-if="chosen" class="size-2.5 shrink-0 rounded-full" :style="{ background: chosen.color ?? 'var(--color-primary)' }" />
      <span class="truncate">{{ chosen ? local(chosen) : t('bookings.all_staff') }}</span>
      <X
        v-if="chosen"
        class="ms-auto size-4 shrink-0 text-muted hover:text-danger"
        role="button"
        :aria-label="t('bookings.all_staff')"
        @click.stop="pick(null)"
      />
      <ChevronDown v-else class="ms-auto size-4 shrink-0" />
    </button>
    <div v-if="open" class="absolute start-0 top-full z-40 mt-1 w-72 rounded-lg border border-line bg-surface p-2 shadow-lg">
      <div class="relative mb-2">
        <Search class="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          ref="input"
          v-model="query"
          type="search"
          class="h-9 w-full rounded-lg border border-line ps-8 pe-2 text-sm"
          :placeholder="t('bookings.board.find_staff')"
          :aria-label="t('bookings.board.find_staff')"
          @keydown.enter.prevent="found[0] && pick(found[0].id)"
          @keydown.esc="open = false"
        />
      </div>
      <ul class="max-h-72 overflow-y-auto text-sm" role="listbox">
        <li>
          <button
            type="button"
            role="option"
            :aria-selected="!model"
            class="w-full rounded-md px-2 py-1.5 text-start hover:bg-surface-muted"
            @click="pick(null)"
          >
            {{ t('bookings.all_staff') }}
          </button>
        </li>
        <li v-if="loading" class="px-2 py-1.5 text-muted">…</li>
        <li v-for="p in found.slice(0, LIMIT)" :key="p.id">
          <button
            type="button"
            role="option"
            :aria-selected="model === p.id"
            class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start hover:bg-surface-muted"
            :class="model === p.id ? 'bg-primary-soft font-medium' : ''"
            @click="pick(p.id)"
          >
            <span class="size-2.5 shrink-0 rounded-full" :style="{ background: p.color ?? 'var(--color-primary)' }" />
            <span class="truncate">{{ local(p) }}</span>
            <span v-if="p.code" class="ms-auto text-xs text-muted" dir="ltr">{{ p.code }}</span>
          </button>
        </li>
        <li v-if="found.length > LIMIT" class="px-2 py-1.5 text-xs text-muted">
          {{ t('bookings.more_staff', { n: found.length - LIMIT }) }}
        </li>
      </ul>
    </div>
  </div>
</template>
