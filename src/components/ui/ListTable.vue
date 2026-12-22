<script setup lang="ts" generic="T extends { id: string }">
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-vue-next'
import { computed, getCurrentInstance } from 'vue'
import { useI18n } from 'vue-i18n'
import type { GroupNode, ListRow } from '@/composables/useListView'
import AppSpinner from './AppSpinner.vue'

export interface Column {
  key: string
  label: string
  sortable?: boolean
  align?: 'start' | 'end'
  class?: string
}

/**
 * The list of a list view: sortable columns, and when grouped, collapsible group rows with
 * counts and a pager inside large groups (as in Odoo).
 */
const props = defineProps<{
  rows: ListRow<T>[]
  columns: Column[]
  loading?: boolean
  sort?: string
  emptyText?: string
  groupPages?: (node: GroupNode<T>) => { from: number; to: number; last: number }
}>()

const emit = defineEmits<{
  sort: [sort: string]
  rowClick: [row: T]
  toggleGroup: [node: GroupNode<T>]
  groupPage: [node: GroupNode<T>, page: number]
}>()

const { t } = useI18n()

// Rows look clickable only when the page listens for row clicks.
const instance = getCurrentInstance()
const clickable = computed(() => !!instance?.vnode.props?.onRowClick)

function cellValue(row: T, key: string): unknown {
  return (row as Record<string, unknown>)[key] ?? '—'
}

function toggleSort(column: Column): void {
  if (!column.sortable) return
  emit('sort', props.sort === column.key ? `-${column.key}` : column.key)
}

function sortIcon(column: Column) {
  if (props.sort === column.key) return ArrowUp
  if (props.sort === `-${column.key}`) return ArrowDown
  return ArrowUpDown
}
const sorted = (column: Column) => props.sort === column.key || props.sort === `-${column.key}`

const indent = (depth: number) => ({ paddingInlineStart: `${1 + depth * 1.5}rem` })
</script>

<template>
  <div class="relative overflow-x-auto">
    <table class="w-full text-sm">
      <thead>
        <tr class="border-b border-line text-start text-xs font-semibold text-muted">
          <th
            v-for="column in columns"
            :key="column.key"
            scope="col"
            class="px-4 py-3 font-semibold whitespace-nowrap"
            :class="[column.align === 'end' ? 'text-end' : 'text-start', column.class]"
            :aria-sort="sort === column.key ? 'ascending' : sort === `-${column.key}` ? 'descending' : undefined"
          >
            <button
              v-if="column.sortable"
              type="button"
              class="group inline-flex items-center gap-1 hover:text-ink"
              :class="sorted(column) ? 'text-ink' : ''"
              @click="toggleSort(column)"
            >
              {{ column.label }}
              <component
                :is="sortIcon(column)"
                class="size-3.5"
                :class="sorted(column) ? '' : 'opacity-0 group-hover:opacity-50 group-focus-visible:opacity-50'"
              />
            </button>
            <template v-else>{{ column.label }}</template>
          </th>
        </tr>
      </thead>
      <tbody>
        <template v-for="row in rows" :key="row.key">
          <tr v-if="row.kind === 'group'" class="border-b border-line bg-surface-muted/50 hover:bg-surface-muted">
            <td :colspan="columns.length" class="py-2 pe-4" :style="indent(row.node.depth)">
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  class="flex min-w-0 flex-1 items-center gap-1.5 text-start font-semibold text-ink"
                  :aria-expanded="row.node.open"
                  @click="emit('toggleGroup', row.node)"
                >
                  <LoaderCircle v-if="row.node.loading" class="size-4 shrink-0 animate-spin text-muted" />
                  <ChevronDown v-else-if="row.node.open" class="size-4 shrink-0 text-muted" />
                  <ChevronRight v-else class="size-4 shrink-0 text-muted rtl:rotate-180" />
                  <span class="truncate">{{ row.node.label }}</span>
                  <span class="font-normal text-muted">({{ row.node.count.toLocaleString('en') }})</span>
                </button>
                <span
                  v-if="row.node.open && row.node.records && groupPages && groupPages(row.node).last > 1"
                  class="flex items-center gap-1 text-xs text-muted"
                  dir="ltr"
                >
                  {{ groupPages(row.node).from.toLocaleString('en') }}-{{ groupPages(row.node).to.toLocaleString('en') }} /
                  {{ row.node.count.toLocaleString('en') }}
                  <button
                    type="button"
                    class="grid size-6 place-items-center rounded hover:bg-line disabled:opacity-40"
                    :disabled="row.node.page <= 1"
                    :aria-label="t('common.previous')"
                    @click="emit('groupPage', row.node, row.node.page - 1)"
                  >
                    <ChevronLeft class="size-3.5" />
                  </button>
                  <button
                    type="button"
                    class="grid size-6 place-items-center rounded hover:bg-line disabled:opacity-40"
                    :disabled="row.node.page >= groupPages(row.node).last"
                    :aria-label="t('common.next')"
                    @click="emit('groupPage', row.node, row.node.page + 1)"
                  >
                    <ChevronRight class="size-3.5" />
                  </button>
                </span>
              </div>
            </td>
          </tr>
          <tr
            v-else-if="row.kind === 'record'"
            class="border-b border-line last:border-0 hover:bg-surface-muted/60"
            :class="{ 'cursor-pointer': clickable }"
            @click="emit('rowClick', row.record)"
          >
            <td
              v-for="(column, index) in columns"
              :key="column.key"
              class="py-3 pe-4"
              :class="[column.align === 'end' ? 'text-end' : 'text-start', column.class]"
              :style="index === 0 ? indent(row.depth) : { paddingInlineStart: '1rem' }"
            >
              <slot :name="`cell-${column.key}`" :row="row.record">{{ cellValue(row.record, column.key) }}</slot>
            </td>
          </tr>
        </template>
        <!-- Room for the spinner while the first page loads, so it doesn't sit on the headings. -->
        <tr v-if="loading && rows.length === 0" aria-hidden="true">
          <td :colspan="columns.length" class="h-40" />
        </tr>
        <tr v-if="!loading && rows.length === 0">
          <td :colspan="columns.length" class="px-4 py-12 text-center text-muted">{{ emptyText ?? t('common.no_results') }}</td>
        </tr>
      </tbody>
    </table>
    <div v-if="loading" class="absolute inset-0 grid place-items-center bg-surface/60">
      <AppSpinner class="size-6 text-muted" />
    </div>
  </div>
</template>
