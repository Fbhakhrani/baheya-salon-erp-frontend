<script setup lang="ts">
import { Check, ChevronDown, Layers } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { INTERVALS, isTemporal, parseGroupBy, pick } from './query'
import type { FieldDefinition } from './types'
import type { SearchController } from './useSearch'

const props = defineProps<{ search: SearchController }>()

const { t, locale } = useI18n()
const openField = ref<string | null>(null)
const custom = ref('')

const fieldOf = (key: string): FieldDefinition | undefined => props.search.definition.value?.fields.find((f) => f.key === key)

/** Menu entries: one per field, so a date field shows its intervals in a sub-list. */
const entries = computed(() => {
  const seen = new Set<string>()
  return (props.search.definition.value?.group_bys ?? []).flatMap((spec) => {
    const { field } = parseGroupBy(spec)
    const definition = fieldOf(field)
    if (!definition || seen.has(field)) return []
    seen.add(field)
    return [definition]
  })
})

/** Fields for "Add Custom Group": groupable and not already in the menu. */
const customFields = computed(() =>
  (props.search.definition.value?.fields ?? []).filter((f) => f.groupable && !entries.value.some((e) => e.key === f.key)),
)

/** Active group-bys added through "Add Custom Group" are listed too, so they can be unticked. */
const extraActive = computed(() =>
  props.search.state.value.groupBy
    .map((spec) => fieldOf(parseGroupBy(spec).field))
    .filter((f): f is FieldDefinition => !!f && !entries.value.some((e) => e.key === f.key)),
)

const activeSpec = (field: string) => props.search.state.value.groupBy.find((spec) => parseGroupBy(spec).field === field)

function toggle(field: FieldDefinition): void {
  if (isTemporal(field)) {
    openField.value = openField.value === field.key ? null : field.key
    return
  }
  props.search.toggleGroupBy(field.key)
}

function addCustom(): void {
  const field = fieldOf(custom.value)
  if (field) props.search.toggleGroupBy(isTemporal(field) ? `${field.key}:month` : field.key)
  custom.value = ''
}
</script>

<template>
  <div>
    <h3 class="mb-1 flex items-center gap-2 px-3 py-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
      <Layers class="size-3.5" /> {{ t('search.group_by') }}
    </h3>
    <ul>
      <li v-for="field in [...entries, ...extraActive]" :key="field.key">
        <button type="button" class="menu-item" :aria-pressed="!!activeSpec(field.key)" @click="toggle(field)">
          <Check class="size-4 shrink-0" :class="activeSpec(field.key) ? 'text-ink' : 'invisible'" />
          <span class="flex-1">{{ pick(field.label, locale) }}</span>
          <ChevronDown
            v-if="isTemporal(field)"
            class="size-4 text-subtle transition-transform"
            :class="{ 'rotate-180': openField === field.key }"
          />
        </button>
        <ul v-if="isTemporal(field) && openField === field.key" class="pb-1">
          <li v-for="interval in INTERVALS" :key="interval">
            <button type="button" class="menu-item ps-10" @click="search.toggleGroupBy(`${field.key}:${interval}`)">
              <Check class="size-4 shrink-0" :class="activeSpec(field.key) === `${field.key}:${interval}` ? 'text-ink' : 'invisible'" />
              {{ t(`search.intervals.${interval}`) }}
            </button>
          </li>
        </ul>
      </li>
      <li v-if="customFields.length" role="separator" class="my-1 border-t border-line" />
      <li v-if="customFields.length" class="px-3 py-1.5">
        <label class="sr-only" for="custom-group">{{ t('search.add_custom_group') }}</label>
        <select
          id="custom-group"
          v-model="custom"
          class="h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm"
          @change="addCustom"
        >
          <option value="" disabled>{{ t('search.add_custom_group') }}</option>
          <option v-for="field in customFields" :key="field.key" :value="field.key">{{ pick(field.label, locale) }}</option>
        </select>
      </li>
    </ul>
  </div>
</template>
