<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import type { MaintenanceWindow } from '@/modules/branches/api'

/** A branch's weekly maintenance closures: a day, a start time and an end (the next morning if earlier). */
const model = defineModel<MaintenanceWindow[]>({ required: true })
defineProps<{ disabled?: boolean; error?: string }>()
const { t } = useI18n()
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const

function add(): void {
  model.value = [...model.value, { day: 'sat', start: '22:00', end: '07:00' }]
}

function set(i: number, part: keyof MaintenanceWindow, value: string): void {
  model.value = model.value.map((w, j) => (j === i ? { ...w, [part]: value } : w))
}

function remove(i: number): void {
  model.value = model.value.filter((_, j) => j !== i)
}

/** "Saturday 22:00 → Sunday 07:00" */
function nextDay(day: MaintenanceWindow['day']): string {
  return DAYS[(DAYS.indexOf(day) + 1) % 7] ?? day
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <p v-if="!model.length" class="text-sm text-subtle">{{ t('branches.maintenance.none') }}</p>
    <div v-for="(w, i) in model" :key="i" class="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2">
      <select
        :value="w.day"
        :disabled="disabled"
        :aria-label="t('branches.maintenance.day')"
        class="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
        @change="set(i, 'day', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="d in DAYS" :key="d" :value="d">{{ t(`hours.days.${d}`) }}</option>
      </select>
      <input
        type="time"
        dir="ltr"
        :value="w.start"
        :disabled="disabled"
        :aria-label="t('branches.maintenance.from')"
        class="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
        @change="set(i, 'start', ($event.target as HTMLInputElement).value)"
      />
      <span class="text-subtle">→</span>
      <span v-if="w.end <= w.start" class="text-sm text-ink-soft">{{ t(`hours.days.${nextDay(w.day)}`) }}</span>
      <input
        type="time"
        dir="ltr"
        :value="w.end"
        :disabled="disabled"
        :aria-label="t('branches.maintenance.to')"
        class="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
        @change="set(i, 'end', ($event.target as HTMLInputElement).value)"
      />
      <button
        v-if="!disabled"
        type="button"
        class="ms-auto grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
        :aria-label="t('common.remove')"
        @click="remove(i)"
      >
        <Trash2 class="size-4" />
      </button>
    </div>
    <button
      v-if="!disabled"
      type="button"
      class="inline-flex items-center gap-1.5 self-start text-sm font-medium text-info hover:underline"
      @click="add"
    >
      <Plus class="size-4" />{{ t('branches.maintenance.add') }}
    </button>
    <p v-if="error" class="text-xs text-danger" role="alert">{{ error }}</p>
  </div>
</template>
