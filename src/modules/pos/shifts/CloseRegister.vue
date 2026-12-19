<script setup lang="ts">
import { halalas, sar } from '@/app/money'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { DENOMINATIONS, NOT_COUNTED, type CashShift, type ClosePayload } from './api'

/**
 * Closing the register: the cash in the drawer (typed, or counted note by note), and every other
 * way of paying taken in this shift against its terminal or portal total, with its batch number.
 * In a blind close the expected figures stay hidden until the cashier has counted.
 */
const props = defineProps<{ shift: CashShift; errors?: Record<string, string> }>()
const { t } = useI18n()
const format = useFormat()

const byNotes = ref(false)
const cash = ref<string>('')
const notes = ref('')
const denominations = reactive<Record<string, string>>({})
const counts = reactive<Record<string, { counted: string; reference: string }>>({})

/** Card, STC Pay, Tabby, Tamara, Amazon, bank transfers taken in this shift. */
const methods = computed(() => Object.keys(props.shift.totals?.by_method ?? {}).filter((m) => !NOT_COUNTED.includes(m)))
watch(
  methods,
  (list) => {
    for (const m of list) counts[m] ??= { counted: '', reference: '' }
  },
  { immediate: true },
)

const fromNotes = computed(() => DENOMINATIONS.reduce((sum, d) => sum + Number(d) * (Number(denominations[d]) || 0), 0))
const countedCash = computed(() => (byNotes.value ? fromNotes.value : Number(cash.value || 0)))
const blind = computed(() => props.shift.blind)
const expected = (method: string): number | null => {
  if (blind.value) return null
  const v = method === 'cash' ? props.shift.totals?.expected_cash : props.shift.totals?.by_method[method]
  return v === null || v === undefined ? null : Number(v)
}
const difference = (method: string, counted: number): number | null => {
  const e = expected(method)
  return e === null ? null : sar(halalas(counted) - halalas(e))
}
const differs = computed(
  () =>
    (difference('cash', countedCash.value) ?? 0) !== 0 ||
    methods.value.some((m) => (difference(m, Number(counts[m]?.counted || 0)) ?? 0) !== 0),
)
const ready = computed(
  () => (byNotes.value ? fromNotes.value >= 0 : cash.value !== '') && methods.value.every((m) => (counts[m]?.counted ?? '') !== ''),
)

function payload(): ClosePayload {
  return {
    counted_cash: byNotes.value ? null : Number(cash.value || 0),
    denominations: byNotes.value
      ? Object.fromEntries(DENOMINATIONS.filter((d) => Number(denominations[d]) > 0).map((d) => [d, Number(denominations[d])]))
      : null,
    counts: Object.fromEntries(
      methods.value.map((m) => [
        m,
        { counted: counts[m]!.counted === '' ? null : Number(counts[m]!.counted), reference: counts[m]!.reference.trim() || null },
      ]),
    ),
    notes: notes.value.trim() || null,
  }
}
defineExpose({ payload, ready })

const signed = (v: number): string => (v > 0 ? '+' : v < 0 ? '−' : '') + format.money(Math.abs(v))
const tone = (v: number | null) => (v === null ? '' : v < 0 ? 'text-danger' : v > 0 ? 'text-warning' : 'text-success')
</script>

<template>
  <div class="grid gap-4 text-sm">
    <p class="text-ink-soft">{{ blind ? t('shifts.close_intro_blind') : t('shifts.close_intro_method') }}</p>

    <!-- Cash -->
    <section class="rounded-lg border border-line p-3">
      <div class="mb-2 flex items-center justify-between gap-2">
        <p class="font-medium">{{ t('pos.methods.cash') }}</p>
        <label class="inline-flex items-center gap-2 text-xs">
          <input v-model="byNotes" type="checkbox" class="size-4 accent-primary" />
          {{ t('shifts.count_by_notes') }}
        </label>
      </div>
      <div v-if="byNotes" class="grid grid-cols-3 gap-2 sm:grid-cols-5">
        <label v-for="d in DENOMINATIONS" :key="d" class="grid min-w-0 gap-0.5">
          <span class="text-[11px] text-muted" dir="ltr">{{ Number(d) >= 1 ? `${d} SAR` : `${Number(d).toFixed(2)} SAR` }}</span>
          <input
            v-model="denominations[d]"
            type="number"
            min="0"
            step="1"
            inputmode="numeric"
            dir="ltr"
            class="h-9 w-full min-w-0 rounded-lg border border-line px-2 text-end"
            :aria-label="`${d} SAR`"
          />
        </label>
      </div>
      <input
        v-else
        v-model="cash"
        type="number"
        min="0"
        step="0.01"
        dir="ltr"
        class="h-10 w-full rounded-lg border border-line px-3 text-end"
        :aria-label="t('shifts.counted_cash')"
        :aria-invalid="!!errors?.counted_cash"
      />
      <div class="mt-2 grid grid-cols-3 gap-2 text-xs">
        <span class="text-muted"
          >{{ t('shifts.counted') }}: <b class="text-ink" dir="ltr">{{ format.money(countedCash) }}</b></span
        >
        <span v-if="expected('cash') !== null" class="text-muted"
          >{{ t('shifts.expected') }}: <span dir="ltr">{{ format.money(expected('cash')!) }}</span></span
        >
        <span
          v-if="difference('cash', countedCash) !== null"
          class="text-end font-medium"
          :class="tone(difference('cash', countedCash))"
          dir="ltr"
          >{{ signed(difference('cash', countedCash)!) }}</span
        >
      </div>
      <p v-if="errors?.counted_cash" class="mt-1 text-xs text-danger">{{ errors.counted_cash }}</p>
    </section>

    <!-- Every other way of paying -->
    <section v-for="m in methods" :key="m" class="rounded-lg border border-line p-3">
      <p class="mb-2 font-medium">{{ t(`pos.methods.${m}`) }}</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t(m === 'card' ? 'shifts.terminal_total' : 'shifts.portal_total') }} *</span>
          <input
            v-model="counts[m]!.counted"
            type="number"
            step="0.01"
            dir="ltr"
            class="h-10 rounded-lg border border-line px-3 text-end"
            :aria-invalid="!!errors?.[`counts.${m}.counted`]"
          />
        </label>
        <label class="grid gap-1">
          <span class="text-xs text-ink-soft">{{ t('shifts.batch_reference') }}</span>
          <input v-model="counts[m]!.reference" maxlength="80" dir="ltr" class="h-10 rounded-lg border border-line px-3" />
        </label>
      </div>
      <div v-if="expected(m) !== null && counts[m]!.counted !== ''" class="mt-2 flex justify-between text-xs">
        <span class="text-muted"
          >{{ t('shifts.expected') }}: <span dir="ltr">{{ format.money(expected(m)!) }}</span></span
        >
        <span class="font-medium" :class="tone(difference(m, Number(counts[m]!.counted)))" dir="ltr">{{
          signed(difference(m, Number(counts[m]!.counted))!)
        }}</span>
      </div>
      <p v-if="errors?.[`counts.${m}.counted`]" class="mt-1 text-xs text-danger">{{ errors[`counts.${m}.counted`] }}</p>
    </section>

    <label class="grid gap-1">
      <span class="text-xs font-medium text-ink-soft">{{ t('shifts.notes') }}{{ differs ? ' *' : '' }}</span>
      <textarea
        v-model="notes"
        rows="2"
        maxlength="1000"
        class="rounded-lg border border-line px-3 py-2"
        :placeholder="t('shifts.difference_hint')"
        :aria-invalid="!!errors?.notes"
      />
      <span v-if="errors?.notes" class="text-xs text-danger">{{ errors.notes }}</span>
    </label>
  </div>
</template>
