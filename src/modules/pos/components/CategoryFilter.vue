<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core'
import { Check, ChevronDown, Search, X } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Filter by category that stays one line however many categories there are: a button that
 * opens a searchable list of all of them (with how many items each has), and a strip of quick
 * picks — the chosen one, those used lately, then the largest — that scrolls sideways.
 */
export interface FilterCategory {
  id: string
  name_en: string
  name_ar: string | null
  count: number
}

const model = defineModel<string | null>({ required: true })
const props = defineProps<{
  categories: FilterCategory[]
  /** Remembers the recent picks per list (services, products). */
  storageKey: string
  /** How many quick picks to show beside the button. */
  quick?: number
}>()
const { t, locale } = useI18n()
const local = (c: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && c.name_ar) || c.name_en

// ---------- Recently used ----------

const recentKey = computed(() => `pos.recent-categories.${props.storageKey}`)
const recent = ref<string[]>(read())
function read(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(`pos.recent-categories.${props.storageKey}`) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
watch(model, (id) => {
  if (!id) return
  recent.value = [id, ...recent.value.filter((x) => x !== id)].slice(0, 12)
  try {
    localStorage.setItem(recentKey.value, JSON.stringify(recent.value))
  } catch {
    // Remembering is a convenience only.
  }
})

const byId = computed(() => new Map(props.categories.map((c) => [c.id, c])))
const selected = computed(() => (model.value ? (byId.value.get(model.value) ?? null) : null))

const quickPicks = computed(() => {
  const ids: string[] = []
  const add = (id: string | null | undefined) => {
    if (id && byId.value.has(id) && !ids.includes(id)) ids.push(id)
  }
  add(model.value)
  recent.value.forEach(add)
  ;[...props.categories].sort((a, b) => b.count - a.count).forEach((c) => add(c.id))
  return ids.slice(0, props.quick ?? 10).map((id) => byId.value.get(id)!)
})

// ---------- The full list ----------

const open = ref(false)
const query = ref('')
const highlighted = ref(0)
const root = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const list = ref<HTMLElement | null>(null)

const found = computed(() => {
  const q = query.value.trim().toLowerCase()
  const all = [...props.categories].sort((a, b) => local(a).localeCompare(local(b), locale.value))
  return q ? all.filter((c) => `${c.name_en} ${c.name_ar ?? ''}`.toLowerCase().includes(q)) : all
})
const total = computed(() => props.categories.reduce((n, c) => n + c.count, 0))
/** Row 0 is "All categories" while nothing is searched. */
const rows = computed<(FilterCategory | null)[]>(() => (query.value.trim() ? found.value : [null, ...found.value]))

async function toggle(): Promise<void> {
  open.value = !open.value
  if (!open.value) return
  query.value = ''
  highlighted.value = Math.max(
    0,
    rows.value.findIndex((r) => (r?.id ?? null) === model.value),
  )
  await nextTick()
  input.value?.focus()
  scrollToHighlighted()
}

function choose(c: FilterCategory | null): void {
  model.value = c?.id ?? null
  open.value = false
}

function scrollToHighlighted(): void {
  void nextTick(() => list.value?.querySelector<HTMLElement>(`[data-row="${highlighted.value}"]`)?.scrollIntoView({ block: 'nearest' }))
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const n = rows.value.length
    if (!n) return
    highlighted.value = (highlighted.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
    scrollToHighlighted()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const row = rows.value[highlighted.value]
    if (row !== undefined) choose(row)
  }
}
watch(query, () => (highlighted.value = 0))

onClickOutside(root, () => (open.value = false))
onKeyStroke('Escape', () => (open.value = false), { target: root })

const strip = ref<HTMLElement | null>(null)
watch(model, () => void nextTick(() => strip.value?.scrollTo({ left: 0, behavior: 'smooth' })))
</script>

<template>
  <div ref="root" class="relative flex items-center gap-2">
    <!-- All categories -->
    <button
      type="button"
      class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium"
      :class="selected ? 'border-primary bg-primary text-white' : 'border-line-strong text-ink hover:border-primary'"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span class="max-w-44 truncate">{{ selected ? local(selected) : t('pos.categories.all', { n: categories.length }) }}</span>
      <ChevronDown class="size-3.5 transition-transform" :class="open ? 'rotate-180' : ''" />
    </button>
    <button
      v-if="selected"
      type="button"
      class="-ms-1 grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-muted hover:text-ink"
      :aria-label="t('pos.categories.clear')"
      :title="t('pos.categories.clear')"
      @click="model = null"
    >
      <X class="size-3.5" />
    </button>

    <!-- Quick picks: one line, scrolls sideways -->
    <div class="relative min-w-0 flex-1">
      <div ref="strip" class="no-scrollbar flex gap-1.5 overflow-x-auto pe-6" role="group" :aria-label="t('pos.categories.quick')">
        <button
          v-for="c in quickPicks.filter((q) => q.id !== model)"
          :key="c.id"
          type="button"
          class="h-8 shrink-0 rounded-full border border-line px-3 text-xs whitespace-nowrap text-ink-soft hover:border-primary hover:text-ink"
          @click="model = c.id"
        >
          {{ local(c) }}
        </button>
      </div>
      <span class="pointer-events-none absolute inset-y-0 end-0 w-8 bg-gradient-to-l from-surface rtl:bg-gradient-to-r" />
    </div>

    <!-- The full, searchable list -->
    <div
      v-if="open"
      class="absolute start-0 top-full z-30 mt-1.5 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
    >
      <div class="relative border-b border-line p-2">
        <Search class="pointer-events-none absolute start-4.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          ref="input"
          v-model="query"
          type="search"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="open"
          aria-controls="pos-category-list"
          :aria-label="t('pos.categories.search')"
          :placeholder="t('pos.categories.search')"
          class="h-9 w-full rounded-lg border border-line ps-8 pe-3 text-sm focus:border-primary focus:outline-none"
          @keydown="onKeydown"
        />
      </div>
      <ul id="pos-category-list" ref="list" role="listbox" class="max-h-80 overflow-y-auto py-1">
        <li
          v-for="(c, i) in rows"
          :key="c?.id ?? 'all'"
          :data-row="i"
          role="option"
          :aria-selected="(c?.id ?? null) === model"
          class="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm"
          :class="i === highlighted ? 'bg-surface-muted' : ''"
          @mousedown.prevent="choose(c)"
          @mouseenter="highlighted = i"
        >
          <Check class="size-4 shrink-0" :class="(c?.id ?? null) === model ? 'text-primary' : 'invisible'" />
          <span class="min-w-0 flex-1 truncate" :class="c ? 'text-ink' : 'font-medium text-ink'">{{
            c ? local(c) : t('pos.categories.all_plain')
          }}</span>
          <span class="shrink-0 text-xs text-muted tabular-nums">{{ c ? c.count : total }}</span>
        </li>
        <li v-if="!rows.length" class="px-3 py-4 text-center text-sm text-muted">{{ t('common.no_results') }}</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.no-scrollbar {
  scrollbar-width: none;
}
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
</style>
