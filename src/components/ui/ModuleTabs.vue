<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useSession } from '@/modules/auth/session'

/**
 * A module's sections, under its page header.
 *
 * On a section's own page (a list, a board) the sections show as tabs. On a page inside a section
 * (one journal entry, a new order, an employee's file) the tabs would read as if they belonged to
 * that record, so instead the page shows only the way back to its section.
 */
export interface ModuleTab {
  /** The section's route. */
  name: string
  /** Translation key of its label. */
  label: string
  permission?: string
  /** Pages inside the section whose route name does not start with the section's own. */
  inner?: string[]
}

const props = defineProps<{ tabs: ModuleTab[]; label: string }>()

const { t } = useI18n()
const route = useRoute()
const session = useSession()

const visible = computed(() => props.tabs.filter((tab) => !tab.permission || session.can(tab.permission)))
const current = computed(() => String(route.name ?? ''))

/**
 * A page inside a section: its route starts with the section's (orders → orders.create), or is
 * named for one of its records (orders → order, order.create).
 */
function isInside(tab: ModuleTab, name: string): boolean {
  const record = tab.name.replace(/s$/, '')
  return (
    name.startsWith(`${tab.name}.`) ||
    (record !== tab.name && (name === record || name.startsWith(`${record}.`))) ||
    (tab.inner ?? []).includes(name)
  )
}

const onSection = computed(() => visible.value.some((tab) => tab.name === current.value))
/** The most specific section wins: a journal entry belongs to Journal entries, not to the module's Overview. */
const parent = computed(() =>
  onSection.value
    ? null
    : ([...props.tabs].filter((tab) => isInside(tab, current.value)).sort((a, b) => b.name.length - a.name.length)[0] ?? null),
)
</script>

<template>
  <nav v-if="parent" class="mb-5 print:hidden" :aria-label="t(label)" data-test="module-back">
    <RouterLink
      :to="{ name: parent.name }"
      class="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-surface-muted hover:text-ink"
    >
      <ArrowLeft class="size-4 rtl:-scale-x-100" aria-hidden="true" />
      {{ t('common.back_to', { page: t(parent.label) }) }}
    </RouterLink>
  </nav>
  <nav v-else v-tab-bar class="mb-6 tab-bar gap-1 tab-bar-line print:hidden" :aria-label="t(label)" data-test="module-tabs">
    <RouterLink
      v-for="tab in visible"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="border-b-2 px-4 py-2.5 text-sm whitespace-nowrap"
      :class="tab.name === current ? 'border-primary font-medium text-ink' : 'border-transparent text-muted hover:text-ink'"
      :data-active="tab.name === current"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
