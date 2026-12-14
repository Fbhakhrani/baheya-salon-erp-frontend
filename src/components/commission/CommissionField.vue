<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import type { CommissionRate, CommissionType } from '@/types/api'
import { formatCommission } from './format'

/**
 * Choose between the rate that applies anyway (inherited) and an own rate.
 * Clearing the own rate sends nulls, so the record falls back to the next level.
 */
const type = defineModel<CommissionType | null>('type', { required: true })
const value = defineModel<string | null>('value', { required: true })

const props = defineProps<{
  /** What applies without an own rate. */
  inherited: Pick<CommissionRate, 'type' | 'value'> | null
  /** "the business default" / "the service rate or the business default". */
  inheritedFrom: string
  error?: string
}>()

const { t } = useI18n()
const format = useFormat()

const own = computed({
  get: () => type.value !== null,
  set: (on: boolean) => {
    if (on) {
      type.value = props.inherited?.type ?? 'percent'
      value.value = props.inherited?.value ?? '0'
    } else {
      type.value = null
      value.value = null
    }
  },
})
</script>

<template>
  <fieldset class="space-y-3">
    <label
      class="flex cursor-pointer items-start gap-3 rounded-lg border p-3"
      :class="!own ? 'border-primary bg-surface-muted/50' : 'border-line'"
    >
      <input v-model="own" type="radio" :value="false" class="mt-1" />
      <span>
        <span class="block text-sm font-medium text-ink">{{ t('commission.use_inherited', { from: inheritedFrom }) }}</span>
        <span v-if="inherited" class="text-sm text-muted" dir="auto">{{
          t('commission.currently', { rate: formatCommission(inherited, format.money) })
        }}</span>
      </span>
    </label>

    <div class="rounded-lg border p-3" :class="own ? 'border-primary bg-surface-muted/50' : 'border-line'">
      <label class="flex cursor-pointer items-start gap-3">
        <input v-model="own" type="radio" :value="true" class="mt-1" />
        <span class="text-sm font-medium text-ink">{{ t('commission.own_rate') }}</span>
      </label>
      <div v-if="own" class="mt-2 flex flex-wrap items-center gap-2 ps-7">
        <select v-model="type" class="h-10 rounded-lg border border-line bg-surface px-3 text-sm" :aria-label="t('commission.type')">
          <option value="percent">{{ t('commission.percent') }}</option>
          <option value="fixed">{{ t('commission.fixed') }}</option>
        </select>
        <span class="relative">
          <input
            v-model="value"
            type="number"
            min="0"
            :max="type === 'percent' ? 100 : undefined"
            step="0.01"
            dir="ltr"
            class="h-10 w-32 rounded-lg border bg-surface ps-3 pe-10 text-sm"
            :class="error ? 'border-danger' : 'border-line'"
            :aria-label="t('commission.value')"
          />
          <span class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-muted">{{
            type === 'percent' ? '%' : t('common.sar')
          }}</span>
        </span>
      </div>
      <p v-if="error" class="mt-1 ps-7 text-xs text-danger">{{ error }}</p>
    </div>
  </fieldset>
</template>
