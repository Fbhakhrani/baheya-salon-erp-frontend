<script setup lang="ts" generic="T extends { id: string }">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ListRow } from '@/composables/useListView'
import { useSort } from '@/composables/useSort'
import ListTable, { type Column } from '@/components/ui/ListTable.vue'

/**
 * A plain table of records (no search or grouping), with the list view's look. Every column
 * with a heading sorts the rows on screen; `sortValues` says what to sort by where the cell
 * shows something other than the row's field of that name (a name, a date, an amount).
 */
const props = defineProps<{
  rows: T[]
  columns: Column[]
  loading?: boolean
  emptyText?: string
  clickable?: boolean
  sortValues?: Record<string, (row: T) => string | number | boolean | null | undefined>
}>()
const emit = defineEmits<{ rowClick: [row: T] }>()

const { locale } = useI18n()
const { sort, sorted } = useSort(toRef(props, 'rows'), props.sortValues ?? {}, '', locale)

const sortable = computed<Column[]>(() => props.columns.map((c) => ({ ...c, sortable: c.sortable ?? !!c.label })))
const listRows = computed<ListRow<T>[]>(() => sorted.value.map((record) => ({ kind: 'record', key: record.id, record, depth: 0 })))
// Rows look clickable only when the table listens for clicks.
const listeners = computed(() => (props.clickable ? { onRowClick: (row: T) => emit('rowClick', row) } : {}))
const cell = (row: T, key: string) => (row as Record<string, unknown>)[key] ?? '—'
</script>

<template>
  <ListTable
    :rows="listRows"
    :columns="sortable"
    :loading="loading"
    :empty-text="emptyText"
    :sort="sort"
    v-bind="listeners"
    @sort="(s: string) => (sort = s)"
  >
    <template v-for="column in columns" :key="column.key" #[`cell-${column.key}`]="{ row }">
      <slot :name="`cell-${column.key}`" :row="row">{{ column.label ? cell(row, column.key) : '' }}</slot>
    </template>
  </ListTable>
</template>
