<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DAYS } from '@/modules/staff/shifts'
import type { DayKey } from '@/types/api'

/** The weekly days off: tap a day to make it a day off, again to make it a working day. */
const model = defineModel<DayKey[]>({ required: true })
defineProps<{ disabled?: boolean }>()
const { t } = useI18n()

function toggle(day: DayKey): void {
  model.value = model.value.includes(day) ? model.value.filter((d) => d !== day) : DAYS.filter((d) => d === day || model.value.includes(d))
}
</script>

<template>
  <div class="flex flex-wrap gap-1.5" role="group" :aria-label="t('staff_shifts.days_off')">
    <button
      v-for="day in DAYS"
      :key="day"
      type="button"
      :disabled="disabled"
      :aria-pressed="model.includes(day)"
      class="h-9 min-w-12 rounded-lg border px-3 text-sm disabled:opacity-60"
      :class="
        model.includes(day) ? 'border-danger bg-danger-soft font-medium text-danger' : 'border-line text-ink-soft hover:border-primary'
      "
      @click="toggle(day)"
    >
      {{ t(`hours.short.${day}`) }}
    </button>
  </div>
</template>
