<script setup lang="ts" generic="T extends { id: string }">
import { computed } from 'vue'
import type { ListRow } from '@/composables/useListView'
import ListTable, { type Column } from '@/components/ui/ListTable.vue'

/** A plain table of records (no search or grouping), with the list view's look. */
const props = defineProps<{ rows: T[]; columns: Column[]; loading?: boolean; emptyText?: string; clickable?: boolean }>()
const emit = defineEmits<{ rowClick: [row: T] }>()

const listRows = computed<ListRow<T>[]>(() => props.rows.map((record) => ({ kind: 'record', key: record.id, record, depth: 0 })))
// Rows look clickable only when the table listens for clicks.
const listeners = computed(() => (props.clickable ? { onRowClick: (row: T) => emit('rowClick', row) } : {}))
const cell = (row: T, key: string) => (row as Record<string, unknown>)[key] ?? '—'
</script>

<template>
  <ListTable :rows="listRows" :columns="columns" :loading="loading" :empty-text="emptyText" v-bind="listeners">
    <template v-for="column in columns" :key="column.key" #[`cell-${column.key}`]="{ row }">
      <slot :name="`cell-${column.key}`" :row="row">{{ column.label ? cell(row, column.key) : '' }}</slot>
    </template>
  </ListTable>
</template>
