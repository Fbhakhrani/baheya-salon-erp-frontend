<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { ChevronDown, ChevronRight, LoaderCircle, Search } from 'lucide-vue-next'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CustomFilterDialog from './CustomFilterDialog.vue'
import FavoriteMenu from './FavoriteMenu.vue'
import FilterMenu from './FilterMenu.vue'
import GroupByMenu from './GroupByMenu.vue'
import { pick } from './query'
import SearchFacet from './SearchFacet.vue'
import type { Localized, SearchFieldDefinition } from './types'
import type { SearchController } from './useSearch'

/**
 * Odoo-style search box: facets, "Search <field> for: …" suggestions, and the
 * Filters / Group By / Favorites panel.
 */
const props = defineProps<{ search: SearchController; favoriteName: string }>()

const { t, locale } = useI18n()
const root = useTemplateRef('root')
const input = useTemplateRef('input')

const term = ref('')
const panelOpen = ref(false)
const customOpen = ref(false)
const highlighted = ref(0)
const expanded = ref<Record<string, { id: string; label: Localized }[] | 'loading'>>({})

onClickOutside(root, () => {
  panelOpen.value = false
  term.value = ''
})

type Suggestion =
  | { kind: 'field'; field: SearchFieldDefinition }
  | { kind: 'record'; field: SearchFieldDefinition; record: { id: string; label: Localized } }
  | { kind: 'empty'; field: SearchFieldDefinition }

const suggestions = computed<Suggestion[]>(() => {
  if (!term.value.trim()) return []
  return (props.search.definition.value?.search_fields ?? []).flatMap((field): Suggestion[] => {
    const records = expanded.value[field.key]
    if (!Array.isArray(records)) return [{ kind: 'field', field }]
    return [
      { kind: 'field', field },
      ...(records.length ? records.map((record): Suggestion => ({ kind: 'record', field, record })) : [{ kind: 'empty' as const, field }]),
    ]
  })
})

watch(term, () => {
  highlighted.value = 0
  expanded.value = {}
  if (term.value) panelOpen.value = false
})

async function expand(field: SearchFieldDefinition): Promise<void> {
  if (!field.relation) return
  if (expanded.value[field.key]) {
    const { [field.key]: _removed, ...rest } = expanded.value
    expanded.value = rest
    return
  }
  expanded.value = { ...expanded.value, [field.key]: 'loading' }
  const records = await props.search.lookup(field.key, term.value.trim())
  expanded.value = { ...expanded.value, [field.key]: records }
}

function choose(suggestion: Suggestion | undefined): void {
  if (!suggestion || suggestion.kind === 'empty') return
  if (suggestion.kind === 'field') props.search.addFieldValue(suggestion.field.key, { label: term.value.trim() })
  else
    props.search.addFieldValue(suggestion.field.key, {
      label: pick(suggestion.record.label, locale.value),
      id: suggestion.record.id,
      names: suggestion.record.label,
    })
  term.value = ''
  input.value?.focus()
}

function onKeydown(event: KeyboardEvent): void {
  const current = suggestions.value[highlighted.value]
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      if (suggestions.value.length) highlighted.value = (highlighted.value + 1) % suggestions.value.length
      break
    case 'ArrowUp':
      event.preventDefault()
      if (suggestions.value.length) highlighted.value = (highlighted.value - 1 + suggestions.value.length) % suggestions.value.length
      break
    case 'ArrowRight':
    case 'ArrowLeft': {
      const forward = (event.key === 'ArrowRight') === (document.documentElement.dir !== 'rtl')
      if (current?.kind === 'field' && current.field.relation && forward !== Boolean(expanded.value[current.field.key])) {
        event.preventDefault()
        void expand(current.field)
      }
      break
    }
    case 'Enter':
      event.preventDefault()
      choose(current)
      break
    case 'Backspace':
      if (term.value === '') props.search.removeLastFacet()
      break
    case 'Escape':
      term.value = ''
      panelOpen.value = false
      break
  }
}
</script>

<template>
  <div ref="root" class="relative w-full">
    <div
      class="flex min-h-10 w-full items-center gap-1.5 rounded-lg border border-line bg-surface ps-3 pe-1 focus-within:border-primary"
      @click="input?.focus()"
    >
      <Search class="size-4 shrink-0 text-subtle" />
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 py-1.5">
        <SearchFacet v-for="facet in search.facets.value" :key="facet.id" :facet="facet" @remove="search.removeFacet(facet.id)" />
        <input
          ref="input"
          v-model="term"
          type="text"
          role="combobox"
          :aria-expanded="suggestions.length > 0"
          aria-autocomplete="list"
          aria-controls="search-suggestions"
          :aria-label="t('common.search')"
          :placeholder="search.facets.value.length ? '' : t('search.placeholder')"
          class="h-7 min-w-32 flex-1 bg-transparent text-sm focus:outline-none"
          @keydown="onKeydown"
        />
      </div>
      <button
        type="button"
        class="grid h-8 w-9 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
        :class="{ 'bg-surface-muted text-ink': panelOpen }"
        :aria-label="t('search.toggle_panel')"
        :aria-expanded="panelOpen"
        @click.stop="panelOpen = !panelOpen"
      >
        <ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': panelOpen }" />
      </button>
    </div>

    <!-- Suggestions while typing -->
    <ul
      v-if="suggestions.length"
      id="search-suggestions"
      role="listbox"
      class="absolute inset-x-0 z-30 mt-1 max-h-96 overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
    >
      <li
        v-for="(suggestion, index) in suggestions"
        :key="
          suggestion.kind === 'record' ? `${suggestion.field.key}:${suggestion.record.id}` : `${suggestion.kind}:${suggestion.field.key}`
        "
        role="option"
        :aria-selected="index === highlighted"
        class="flex cursor-pointer items-center gap-1 py-1.5 pe-3 text-sm"
        :class="[index === highlighted ? 'bg-surface-muted' : '', suggestion.kind === 'field' ? 'ps-2' : 'ps-10']"
        @mouseenter="highlighted = index"
        @mousedown.prevent="choose(suggestion)"
      >
        <template v-if="suggestion.kind === 'field'">
          <button
            v-if="suggestion.field.relation"
            type="button"
            class="grid size-6 place-items-center rounded text-subtle hover:bg-line hover:text-ink"
            :aria-label="t('search.show_records')"
            @mousedown.prevent.stop="expand(suggestion.field)"
          >
            <LoaderCircle v-if="expanded[suggestion.field.key] === 'loading'" class="size-3.5 animate-spin" />
            <ChevronDown v-else-if="expanded[suggestion.field.key]" class="size-3.5" />
            <ChevronRight v-else class="size-3.5 rtl:rotate-180" />
          </button>
          <span v-else class="size-6" />
          <span>
            {{ t('search.search_in') }} <strong class="font-semibold">{{ pick(suggestion.field.label, locale) }}</strong>
            {{ t('search.for') }} <em class="text-ink-soft not-italic">{{ term }}</em>
          </span>
        </template>
        <span v-else-if="suggestion.kind === 'record'">{{ pick(suggestion.record.label, locale) }}</span>
        <span v-else class="text-muted">{{ t('search.no_records') }}</span>
      </li>
    </ul>

    <!-- Filters / Group By / Favorites -->
    <div
      v-if="panelOpen"
      class="absolute end-0 z-30 mt-1 grid w-full max-w-4xl gap-1 rounded-lg border border-line bg-surface py-2 shadow-lg md:grid-cols-3 md:divide-x md:divide-line rtl:md:divide-x-reverse"
    >
      <FilterMenu :search="search" @custom-filter="customOpen = true" />
      <GroupByMenu :search="search" />
      <FavoriteMenu :search="search" :default-name="favoriteName" />
    </div>

    <CustomFilterDialog v-model:open="customOpen" :search="search" />
  </div>
</template>
