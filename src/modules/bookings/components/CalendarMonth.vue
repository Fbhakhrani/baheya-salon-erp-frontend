<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { clock, weekdayShort } from '@/modules/bookings/time'
import type { CalendarRange, RangeVisit } from '@/types/api'

/** A month: six weeks of days with how busy each is and its first bookings; a day opens it. */
const props = defineProps<{ range: CalendarRange; month: string; today: string; timezone: string }>()
const emit = defineEmits<{ open: [id: string]; day: [date: string] }>()
const { t, locale } = useI18n()

const clientName = (v: RangeVisit) =>
  v.client ? (locale.value === 'ar' && v.client.full_name_ar) || v.client.full_name : v.guest_name || t('bookings.walk_in_guest')
const colour = (v: RangeVisit) => v.lines[0]?.staff?.color ?? v.lines[0]?.service.color ?? '#64748b'
const busiest = computed(() => Math.max(1, ...props.range.days.map((d) => d.visits)))
const inMonth = (date: string) => date.slice(0, 7) === props.month.slice(0, 7)
</script>

<template>
  <div class="overflow-x-auto">
    <div class="grid min-w-[56rem] grid-cols-7">
      <div
        v-for="d in range.days.slice(0, 7)"
        :key="`h-${d.date}`"
        class="border-b border-line bg-surface-muted/60 px-2 py-2 text-center text-xs font-medium text-muted"
      >
        {{ weekdayShort(d.date, locale) }}
      </div>
      <div
        v-for="d in range.days"
        :key="d.date"
        role="button"
        tabindex="0"
        class="group flex min-h-32 cursor-pointer flex-col gap-1 border-e border-b border-line p-1.5 text-start hover:bg-surface-muted/50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        :class="inMonth(d.date) ? 'bg-surface' : 'bg-surface-muted/40 text-subtle'"
        :aria-label="t('bookings.open_day')"
        @click="emit('day', d.date)"
        @keydown.enter="emit('day', d.date)"
      >
        <div class="flex items-center justify-between gap-1">
          <span
            class="grid size-7 place-items-center rounded-full text-sm"
            :class="d.date === today ? 'bg-primary font-semibold text-white' : inMonth(d.date) ? 'text-ink' : 'text-subtle'"
            >{{ Number(d.date.slice(8, 10)) }}</span
          >
          <span v-if="d.visits" class="text-xs font-medium text-ink-soft tabular-nums">{{
            t('bookings.visit_count', { count: d.visits }, d.visits)
          }}</span>
        </div>
        <div v-if="d.visits" class="h-1 overflow-hidden rounded-full bg-surface-muted" :title="t('bookings.how_busy')">
          <div class="h-full rounded-full bg-primary/70" :style="{ width: `${Math.round((d.visits / busiest) * 100)}%` }" />
        </div>
        <button
          v-for="v in d.items"
          :key="v.id"
          type="button"
          class="flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-start text-[11px] hover:bg-surface"
          :class="v.status === 'cancelled' ? 'line-through opacity-60' : ''"
          @click.stop="emit('open', v.id)"
        >
          <span class="size-1.5 shrink-0 rounded-full" :style="{ background: colour(v) }" />
          <span class="text-muted" dir="ltr">{{ clock(v.starts_at, timezone) }}</span>
          <span class="truncate text-ink">{{ clientName(v) }}</span>
        </button>
        <span v-if="d.more" class="px-1 text-[11px] font-medium text-primary group-hover:underline">{{
          t('bookings.more_visits', { n: d.more })
        }}</span>
      </div>
    </div>
  </div>
</template>
