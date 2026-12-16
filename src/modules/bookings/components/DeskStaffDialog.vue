<script setup lang="ts">
import { Search, UserRound } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { bookingsApi } from '@/modules/bookings/api'
import { businessToday, clock } from '@/modules/bookings/time'
import type { Availability, DeskLine, DeskVisit } from '@/types/api'

/**
 * Choose who does a service, from the staff who do it at the branch: for a walk-in, those with
 * free time today (or anyone, the next free); for a booking, those free at its time.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ visit: DeskVisit | null; line: DeskLine | null; branchId: string; timezone: string; saving?: boolean }>()
const emit = defineEmits<{ pick: [string | null] }>()

const { t, locale } = useI18n()
const local = (m: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && m.name_ar) || m.name_en
const availability = ref<Availability | null>(null)
const loading = ref(false)
const query = ref('')
const box = ref<HTMLInputElement | null>(null)

const walkIn = computed(() => props.visit?.status === 'waiting')
const time = computed(() => (props.line ? clock(props.line.starts_at, props.timezone) : ''))

watch(open, async (o) => {
  if (!o || !props.visit || !props.line) return
  query.value = ''
  availability.value = null
  loading.value = true
  try {
    availability.value = await bookingsApi.availability({
      branch_id: props.branchId,
      date: walkIn.value ? businessToday(props.timezone) : props.visit.date,
      service_id: props.line.service.id,
      except: props.visit.id,
    })
  } finally {
    loading.value = false
  }
  await nextTick()
  box.value?.focus()
})

/** Free at the booking's time, or with any free time today for a walk-in. */
const free = computed(() => {
  const slots = availability.value?.slots ?? []
  const ids = walkIn.value ? slots.flatMap((s) => s.staff_ids) : (slots.find((s) => s.time === time.value)?.staff_ids ?? [])
  return new Set(ids)
})

/** Walk-ins: when each person is next free today (the first free start), soonest first. */
const nextFree = computed(() => {
  const at = new Map<string, string>()
  for (const slot of availability.value?.slots ?? []) for (const id of slot.staff_ids) if (!at.has(id)) at.set(id, slot.starts_at)
  return at
})
/** Free within the next quarter of an hour counts as free now. */
const freeNow = (id: string) => {
  const at = nextFree.value.get(id)
  return !!at && new Date(at).getTime() - Date.now() <= 15 * 60_000
}

const staff = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return (availability.value?.staff ?? [])
    .filter((m) => {
      const text = `${m.name_en} ${m.name_ar ?? ''} ${m.code ?? ''}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
    .sort((a, b) =>
      walkIn.value
        ? (nextFree.value.get(a.id) ?? '9').localeCompare(nextFree.value.get(b.id) ?? '9')
        : Number(free.value.has(b.id)) - Number(free.value.has(a.id)),
    )
})

function pickFirst(): void {
  const first = staff.value.find((m) => (walkIn.value ? freeNow(m.id) : free.value.has(m.id))) ?? staff.value[0]
  if (first) emit('pick', first.id)
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('desk.choose_staff')" size="lg">
    <div class="space-y-3">
      <p v-if="line" class="text-sm text-muted">
        {{ local(line.service) }} ·
        <span v-if="walkIn">{{ t('desk.walk_in_now') }}</span>
        <span v-else dir="ltr">{{ time }}</span>
      </p>
      <div class="relative">
        <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          ref="box"
          v-model="query"
          type="search"
          autocomplete="off"
          :aria-label="t('pos.booking.search_staff')"
          :placeholder="t('pos.booking.search_staff')"
          class="h-10 w-full rounded-lg border border-line ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
          @keydown.enter.prevent="pickFirst"
        />
      </div>
      <div v-if="loading" class="grid place-items-center py-10"><AppSpinner /></div>
      <div v-else class="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto p-0.5 sm:grid-cols-3">
        <button
          v-if="walkIn && !query.trim()"
          type="button"
          class="flex min-h-16 items-center gap-2 rounded-lg border border-dashed border-line-strong p-3 text-start text-sm text-ink-soft hover:border-primary"
          :disabled="saving"
          @click="emit('pick', null)"
        >
          <UserRound class="size-4" /> {{ t('pos.booking.anyone') }}
        </button>
        <button
          v-for="m in staff"
          :key="m.id"
          type="button"
          class="flex min-h-16 items-center gap-2.5 rounded-lg border p-3 text-start disabled:cursor-not-allowed disabled:opacity-50"
          :class="line?.staff?.id === m.id ? 'border-primary bg-primary-soft' : 'border-line hover:border-primary'"
          :disabled="saving || (!walkIn && !free.has(m.id) && line?.staff?.id !== m.id)"
          @click="emit('pick', m.id)"
        >
          <span
            class="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white"
            :style="{ background: m.color ?? 'var(--color-primary)' }"
            >{{ local(m).slice(0, 1) }}</span
          >
          <span class="min-w-0">
            <span class="block truncate text-sm font-medium text-ink">{{ local(m) }}</span>
            <span class="block text-xs" :class="(walkIn ? freeNow(m.id) : free.has(m.id)) ? 'text-success' : 'text-muted'">
              <template v-if="line?.staff?.id === m.id">{{ t('desk.current') }}</template>
              <template v-else-if="walkIn">{{
                freeNow(m.id)
                  ? t('desk.free_now')
                  : nextFree.get(m.id)
                    ? t('desk.free_from', { time: clock(nextFree.get(m.id)!, timezone) })
                    : t('pos.booking.busy_today')
              }}</template>
              <template v-else>{{ free.has(m.id) ? t('desk.free_at', { time }) : t('desk.busy_at', { time }) }}</template>
            </span>
          </span>
        </button>
        <p v-if="!staff.length" class="col-span-full py-6 text-center text-sm text-muted">{{ t('common.no_results') }}</p>
      </div>
    </div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
    </template>
  </AppDialog>
</template>
