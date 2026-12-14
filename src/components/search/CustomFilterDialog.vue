<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { operatorLabel, pick } from './query'
import RecordPicker from './RecordPicker.vue'
import type { CustomFilter, FieldDefinition, Localized, Operator } from './types'
import type { SearchController } from './useSearch'

/** "Add Custom Filter": rules on any field, matched all together or any of them. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ search: SearchController }>()

const { t, locale } = useI18n()

interface Rule {
  id: number
  field: string
  op: Operator
  value: string
  value2: string
  values: string[]
  labels: Localized[]
}

const fields = computed(() => props.search.definition.value?.fields ?? [])
const match = ref<'all' | 'any'>('all')
const rules = ref<Rule[]>([])
const error = ref('')

const fieldOf = (key: string): FieldDefinition | undefined => fields.value.find((f) => f.key === key)

let nextId = 1

function newRule(): Rule {
  const field = fields.value[0]
  return { id: nextId++, field: field?.key ?? '', op: field?.operators[0] ?? 'ilike', value: '', value2: '', values: [], labels: [] }
}

watch(open, (isOpen) => {
  if (isOpen) {
    match.value = 'all'
    rules.value = [newRule()]
    error.value = ''
  }
})

function changeField(rule: Rule): void {
  rule.op = fieldOf(rule.field)?.operators[0] ?? 'ilike'
  rule.value = rule.value2 = ''
  rule.values = []
  rule.labels = []
}

const needsNoValue = (op: Operator) => ['set', 'not_set', 'is_true', 'is_false'].includes(op)
const inputType = (field?: FieldDefinition) =>
  field?.type === 'number' ? 'number' : field?.type === 'date' || field?.type === 'datetime' ? 'date' : 'text'

function toFilter(): CustomFilter | null {
  const out: CustomFilter = { match: match.value, rules: [] }
  for (const rule of rules.value) {
    const field = fieldOf(rule.field)
    if (!field) return null
    if (needsNoValue(rule.op)) out.rules.push({ field: rule.field, op: rule.op })
    else if (rule.op === 'between') {
      if (rule.value === '' || rule.value2 === '') return null
      out.rules.push({ field: rule.field, op: rule.op, value: [rule.value, rule.value2] })
    } else if (rule.op === 'in' || rule.op === 'not_in') {
      if (!rule.values.length) return null
      out.rules.push({ field: rule.field, op: rule.op, value: rule.values, ...(field.type === 'relation' ? { labels: rule.labels } : {}) })
    } else {
      if (rule.value.trim() === '') return null
      out.rules.push({ field: rule.field, op: rule.op, value: rule.value.trim() })
    }
  }
  return out.rules.length ? out : null
}

function submit(): void {
  const filter = toFilter()
  if (!filter) {
    error.value = t('search.fill_every_rule')
    return
  }
  props.search.addCustom(filter)
  open.value = false
}

function toggleOption(rule: Rule, value: string): void {
  rule.values = rule.values.includes(value) ? rule.values.filter((v) => v !== value) : [...rule.values, value]
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('search.add_custom_filter')" size="lg">
    <p class="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
      {{ t('search.match') }}
      <select v-model="match" class="h-8 rounded-lg border border-line bg-surface px-2 text-sm" :aria-label="t('search.match')">
        <option value="all">{{ t('search.match_all') }}</option>
        <option value="any">{{ t('search.match_any') }}</option>
      </select>
      {{ t('search.of_the_rules') }}
    </p>

    <ul class="space-y-2">
      <li
        v-for="(rule, index) in rules"
        :key="index"
        class="grid gap-2 rounded-lg border border-line p-2 sm:grid-cols-[1fr_auto_1.3fr_auto]"
      >
        <select
          v-model="rule.field"
          class="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
          :aria-label="t('search.field')"
          @change="changeField(rule)"
        >
          <option v-for="field in fields" :key="field.key" :value="field.key">{{ pick(field.label, locale) }}</option>
        </select>
        <select v-model="rule.op" class="h-9 rounded-lg border border-line bg-surface px-2 text-sm" :aria-label="t('search.operator')">
          <option v-for="op in fieldOf(rule.field)?.operators ?? []" :key="op" :value="op">
            {{ operatorLabel(op, fieldOf(rule.field)?.type, t) }}
          </option>
        </select>

        <div class="min-w-0">
          <template v-if="needsNoValue(rule.op)" />
          <div v-else-if="rule.op === 'between'" class="flex items-center gap-2">
            <input
              v-model="rule.value"
              :type="inputType(fieldOf(rule.field))"
              class="h-9 min-w-0 flex-1 rounded-lg border border-line px-2 text-sm"
              :aria-label="t('search.from')"
            />
            <span class="text-xs text-muted">{{ t('search.and') }}</span>
            <input
              v-model="rule.value2"
              :type="inputType(fieldOf(rule.field))"
              class="h-9 min-w-0 flex-1 rounded-lg border border-line px-2 text-sm"
              :aria-label="t('search.to')"
            />
          </div>
          <RecordPicker
            v-else-if="fieldOf(rule.field)?.type === 'relation'"
            v-model:ids="rule.values"
            v-model:labels="rule.labels"
            :lookup="(term) => search.lookup(rule.field, term)"
          />
          <div v-else-if="fieldOf(rule.field)?.type === 'selection'" class="flex flex-wrap gap-1.5">
            <button
              v-for="option in fieldOf(rule.field)?.options ?? []"
              :key="option.value"
              type="button"
              class="h-8 rounded-lg border px-2.5 text-sm"
              :class="rule.values.includes(option.value) ? 'border-primary bg-primary text-white' : 'border-line bg-surface'"
              @click="toggleOption(rule, option.value)"
            >
              {{ pick(option.label, locale) }}
            </button>
          </div>
          <input
            v-else
            v-model="rule.value"
            :type="inputType(fieldOf(rule.field))"
            class="h-9 w-full rounded-lg border border-line px-2 text-sm"
            :aria-label="t('search.value')"
          />
        </div>

        <button
          type="button"
          class="grid size-9 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger disabled:opacity-30"
          :disabled="rules.length === 1"
          :aria-label="t('search.remove_rule')"
          @click="rules.splice(index, 1)"
        >
          <Trash2 class="size-4" />
        </button>
      </li>
    </ul>

    <AppButton class="mt-3" variant="ghost" size="sm" :icon="Plus" @click="rules.push(newRule())">{{ t('search.new_rule') }}</AppButton>
    <p v-if="error" class="mt-2 text-sm text-danger">{{ error }}</p>

    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" @click="submit">{{ t('search.add') }}</AppButton>
    </template>
  </AppDialog>
</template>
