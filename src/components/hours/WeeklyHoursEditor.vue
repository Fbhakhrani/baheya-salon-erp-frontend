<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { WeeklyHours } from '@/types/api'

const model = defineModel<WeeklyHours | null>({ default: null })
/**
 * Hours by day of the week (Saturday first). A closing time before the opening time is after
 * midnight. With `inherit`, null means "same as the branch" and the days are hidden.
 */
const props = defineProps<{
  inherit?: boolean
  inheritLabel?: string
  ownLabel?: string
  template?: WeeklyHours | null
  disabled?: boolean
  error?: string
}>()
const { t } = useI18n()
// One name for both choices, so the browser treats them as one group.
const group = useId()
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const

const own = computed({
  // A record without hours (null or missing) follows the branch.
  get: () => model.value != null,
  set: (on: boolean) => {
    model.value = on ? structuredClone(props.template ?? defaultHours()) : null
  },
})

function defaultHours(): WeeklyHours {
  return Object.fromEntries(DAYS.map((d) => [d, d === 'fri' ? { open: '16:00', close: '23:00' } : { open: '10:00', close: '23:00' }]))
}

function toggleDay(day: string, on: boolean): void {
  if (!model.value) return
  model.value = { ...model.value, [day]: on ? { open: '10:00', close: '22:00' } : null }
}

function setTime(day: string, part: 'open' | 'close', value: string): void {
  const current = model.value?.[day]
  if (!model.value || !current) return
  model.value = { ...model.value, [day]: { ...current, [part]: value } }
}

const overnight = (day: string) => {
  const h = model.value?.[day]
  return !!h && h.close < h.open
}
/** The same time to open and close: open around the clock. */
const allDay = (day: string) => {
  const h = model.value?.[day]
  return !!h && h.close === h.open
}

function everyDayAllDay(): void {
  model.value = Object.fromEntries(DAYS.map((d) => [d, { open: '06:00', close: '06:00' }]))
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div v-if="inherit" class="flex flex-col gap-2" role="radiogroup">
      <label class="flex cursor-pointer items-center gap-2 text-sm">
        <input type="radio" :name="group" :checked="!own" :disabled="disabled" class="accent-primary" @change="own = false" />
        {{ inheritLabel ?? t('hours.same_as_branch') }}
      </label>
      <label class="flex cursor-pointer items-center gap-2 text-sm">
        <input type="radio" :name="group" :checked="own" :disabled="disabled" class="accent-primary" @change="own = true" />
        {{ ownLabel ?? t('hours.own_hours') }}
      </label>
    </div>

    <ul v-if="model" class="flex flex-col divide-y divide-line rounded-lg border border-line">
      <li v-for="day in DAYS" :key="day" class="flex flex-wrap items-center gap-3 px-3 py-2">
        <label class="flex w-28 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            :checked="!!model[day]"
            :disabled="disabled"
            class="size-4 accent-primary"
            @change="toggleDay(day, ($event.target as HTMLInputElement).checked)"
          />
          {{ t(`hours.days.${day}`) }}
        </label>
        <template v-if="model[day]">
          <input
            type="time"
            dir="ltr"
            :value="model[day]!.open"
            :disabled="disabled"
            :aria-label="`${t(`hours.days.${day}`)} ${t('hours.opens')}`"
            class="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
            @change="setTime(day, 'open', ($event.target as HTMLInputElement).value)"
          />
          <span class="text-subtle">–</span>
          <input
            type="time"
            dir="ltr"
            :value="model[day]!.close"
            :disabled="disabled"
            :aria-label="`${t(`hours.days.${day}`)} ${t('hours.closes')}`"
            class="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
            @change="setTime(day, 'close', ($event.target as HTMLInputElement).value)"
          />
          <span v-if="allDay(day)" class="text-xs font-medium text-success">{{ t('hours.all_day') }}</span>
          <span v-else-if="overnight(day)" class="text-xs text-muted">{{ t('hours.after_midnight') }}</span>
        </template>
        <span v-else class="text-sm text-subtle">{{ t('hours.off') }}</span>
      </li>
    </ul>
    <button
      v-if="model && !disabled"
      type="button"
      class="self-start text-xs font-medium text-info hover:underline"
      @click="everyDayAllDay"
    >
      {{ t('hours.set_all_day') }}
    </button>
    <p v-if="error" class="text-xs text-danger" role="alert">{{ error }}</p>
  </div>
</template>
