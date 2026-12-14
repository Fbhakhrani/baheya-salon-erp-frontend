<script setup lang="ts">
import { Check, ChevronDown, Filter } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { periodOptions, pick } from './query'
import type { SearchController } from './useSearch'

const props = defineProps<{ search: SearchController }>()
const emit = defineEmits<{ customFilter: [] }>()

const { t, locale } = useI18n()
const openDate = ref<string | null>(null)

const sections = computed(() => props.search.definition.value?.filters ?? [])
const periods = computed(() => periodOptions(props.search.definition.value?.timezone ?? 'Asia/Riyadh', locale.value))

const isActive = (key: string) => props.search.state.value.filters.includes(key)
const dateSelection = (key: string) => props.search.state.value.dates[key] ?? []
</script>

<template>
  <div>
    <h3 class="mb-1 flex items-center gap-2 px-3 py-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
      <Filter class="size-3.5" /> {{ t('search.filters') }}
    </h3>
    <ul>
      <template v-for="(section, index) in sections" :key="index">
        <li v-if="index > 0" role="separator" class="my-1 border-t border-line" />
        <template v-for="filter in section" :key="filter.key">
          <li v-if="filter.type === 'filter'">
            <button type="button" class="menu-item" :aria-pressed="isActive(filter.key)" @click="search.toggleFilter(filter.key)">
              <Check class="size-4 shrink-0" :class="isActive(filter.key) ? 'text-ink' : 'invisible'" />
              {{ pick(filter.label, locale) }}
            </button>
          </li>
          <li v-else>
            <button
              type="button"
              class="menu-item"
              :aria-expanded="openDate === filter.key"
              @click="openDate = openDate === filter.key ? null : filter.key"
            >
              <Check class="size-4 shrink-0" :class="dateSelection(filter.key).length ? 'text-ink' : 'invisible'" />
              <span class="flex-1">{{ pick(filter.label, locale) }}</span>
              <ChevronDown class="size-4 text-subtle transition-transform" :class="{ 'rotate-180': openDate === filter.key }" />
            </button>
            <ul v-if="openDate === filter.key" class="pb-1">
              <template v-for="(option, i) in periods" :key="option.id">
                <li
                  v-if="i > 0 && option.kind !== periods[i - 1]?.kind"
                  role="separator"
                  class="mx-3 my-1 border-t border-dashed border-line"
                />
                <li>
                  <button type="button" class="menu-item ps-10" @click="search.toggleDate(filter.key, option.id)">
                    <Check class="size-4 shrink-0" :class="dateSelection(filter.key).includes(option.id) ? 'text-ink' : 'invisible'" />
                    {{ option.label }}
                  </button>
                </li>
              </template>
            </ul>
          </li>
        </template>
      </template>
      <li v-if="sections.length" role="separator" class="my-1 border-t border-line" />
      <li>
        <button type="button" class="menu-item text-ink-soft" @click="emit('customFilter')">
          <span class="size-4" />
          {{ t('search.add_custom_filter') }}
        </button>
      </li>
    </ul>
  </div>
</template>
