<script setup lang="ts">
import { Check, UserCheck } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { clock, duration, hijriTitle, shortDate, weekdayShort } from '@/modules/bookings/time'
import type { CalendarRange, RangeVisit } from '@/types/api'

/** A week: one column a day with its bookings in time order; a day's title opens that day. */
defineProps<{ range: CalendarRange; today: string; timezone: string }>()
const emit = defineEmits<{ open: [id: string]; day: [date: string] }>()
const { t, locale } = useI18n()

const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const clientName = (v: RangeVisit) =>
  v.client ? (locale.value === 'ar' && v.client.full_name_ar) || v.client.full_name : v.guest_name || t('bookings.walk_in_guest')
const colour = (v: RangeVisit) => v.lines[0]?.staff?.color ?? v.lines[0]?.service.color ?? '#64748b'
</script>

<template>
  <div class="overflow-x-auto">
    <div class="grid min-w-[70rem] grid-cols-7 divide-x divide-line rtl:divide-x-reverse">
      <section v-for="d in range.days" :key="d.date" class="flex min-w-0 flex-col" :aria-label="d.date">
        <button
          type="button"
          class="sticky top-0 border-b border-line px-3 py-2 text-start hover:bg-surface-muted"
          :class="d.date === today ? 'bg-primary-soft' : 'bg-surface'"
          :title="t('bookings.open_day')"
          @click="emit('day', d.date)"
        >
          <span class="flex items-baseline justify-between gap-2">
            <span class="text-sm font-semibold" :class="d.date === today ? 'text-primary' : 'text-ink'"
              >{{ weekdayShort(d.date, locale) }} {{ shortDate(d.date, locale) }}</span
            >
            <span v-if="d.visits" class="rounded-full bg-surface-muted px-2 text-xs text-ink-soft tabular-nums">{{ d.visits }}</span>
          </span>
          <span class="block truncate text-[11px] text-muted">{{ hijriTitle(d.date, locale) }}</span>
          <span v-if="d.minutes" class="block text-[11px] text-muted">{{
            t('bookings.booked_time', { time: duration(d.minutes, t) })
          }}</span>
        </button>
        <ul class="flex max-h-[calc(100vh-19rem)] min-h-40 flex-col gap-1.5 overflow-y-auto p-2">
          <li v-if="!d.visits" class="px-1 py-2 text-xs text-subtle">{{ t('bookings.no_bookings') }}</li>
          <li v-for="v in d.items" :key="v.id">
            <button
              type="button"
              class="w-full rounded-md border-s-[3px] px-2 py-1.5 text-start text-xs shadow-sm hover:shadow-md"
              :class="{
                'opacity-60': ['completed', 'no_show'].includes(v.status),
                'line-through opacity-50': v.status === 'cancelled',
                'ring-2 ring-warning': v.status === 'in_service',
              }"
              :style="{ borderInlineStartColor: colour(v), background: `color-mix(in srgb, ${colour(v)} 12%, var(--color-surface))` }"
              @click="emit('open', v.id)"
            >
              <span class="flex items-center gap-1 text-[11px] text-muted">
                <span dir="ltr">{{ clock(v.starts_at, timezone) }}</span>
                <UserCheck v-if="v.status === 'arrived'" class="size-3 text-brand" />
                <Check v-if="v.status === 'completed'" class="size-3 text-success" />
                <span v-if="v.paid" class="ms-auto font-medium text-success">{{ t('bookings.paid') }}</span>
              </span>
              <span class="block truncate font-semibold text-ink">{{ clientName(v) }}</span>
              <span v-for="l in v.lines" :key="l.id" class="block truncate text-ink-soft"
                >{{ local(l.service) }}<template v-if="l.staff"> · {{ local(l.staff) }}</template></span
              >
            </button>
          </li>
          <li v-if="d.more">
            <button type="button" class="px-1 text-xs text-primary hover:underline" @click="emit('day', d.date)">
              {{ t('bookings.more_visits', { n: d.more }) }}
            </button>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
