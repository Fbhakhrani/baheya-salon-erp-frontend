<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Paginated } from '@/types/api'

/**
 * Odoo-style pager: "1-20 / 240" with previous / next. Click the range to type another one,
 * e.g. "1-80" shows 80 records per page.
 */
const props = defineProps<{ meta: Paginated<unknown>['meta']; max?: number }>()
const emit = defineEmits<{ change: [page: number, perPage: number] }>()

const { t } = useI18n()
const editing = ref(false)
const draft = ref('')
const field = useTemplateRef('field')

async function edit(): Promise<void> {
  draft.value = `${props.meta.from ?? 0}-${props.meta.to ?? 0}`
  editing.value = true
  await nextTick()
  field.value?.select()
}

function commit(): void {
  editing.value = false
  const match = draft.value.trim().match(/^(\d+)\s*-\s*(\d+)$/)
  if (!match) return
  const from = Math.max(1, Number(match[1]))
  const perPage = Math.min(props.max ?? 100, Math.max(1, Number(match[2]) - from + 1))
  emit('change', Math.floor((from - 1) / perPage) + 1, perPage)
}

const go = (page: number) => emit('change', page, props.meta.per_page)

/** 124609 -> 124,609 */
const n = (value: number | null | undefined) => (value ?? 0).toLocaleString('en')
</script>

<template>
  <div v-if="meta.total" class="flex shrink-0 items-center gap-2 text-sm text-ink-soft">
    <span>
      <input
        v-if="editing"
        ref="field"
        v-model="draft"
        class="h-7 w-20 rounded border border-primary px-1 text-center"
        dir="ltr"
        :aria-label="t('search.records_range')"
        @keydown.enter="commit"
        @keydown.escape="editing = false"
        @blur="commit"
      />
      <button v-else type="button" class="rounded px-1 hover:bg-surface-muted" dir="ltr" :title="t('search.edit_range')" @click="edit">
        {{ n(meta.from) }}-{{ n(meta.to) }}
      </button>
      / <span dir="ltr">{{ n(meta.total) }}</span>
    </span>
    <span class="inline-flex overflow-hidden rounded-lg border border-line">
      <button
        type="button"
        class="grid size-8 place-items-center bg-surface hover:bg-surface-muted disabled:opacity-40"
        :disabled="meta.current_page <= 1"
        :aria-label="t('common.previous')"
        @click="go(meta.current_page - 1)"
      >
        <ChevronLeft class="size-4 rtl:rotate-180" />
      </button>
      <button
        type="button"
        class="grid size-8 place-items-center border-s border-line bg-surface hover:bg-surface-muted disabled:opacity-40"
        :disabled="meta.current_page >= meta.last_page"
        :aria-label="t('common.next')"
        @click="go(meta.current_page + 1)"
      >
        <ChevronRight class="size-4 rtl:rotate-180" />
      </button>
    </span>
  </div>
</template>
