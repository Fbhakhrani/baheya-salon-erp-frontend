<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** A discount as an amount (SAR) or a percent, with a switch between the two. */
const value = defineModel<number>({ default: 0 })
const mode = defineModel<'amount' | 'percent'>('mode', { default: 'amount' })
defineProps<{ id?: string; label: string; size?: 'sm' | 'md' }>()
const { t } = useI18n()

function setMode(next: 'amount' | 'percent'): void {
  if (next === mode.value) return
  mode.value = next
  value.value = 0
}
</script>

<template>
  <div class="inline-flex items-center rounded-lg border border-line bg-surface" :class="size === 'sm' ? 'h-8' : 'h-9'">
    <input
      :id="id"
      v-model.number="value"
      type="number"
      min="0"
      :max="mode === 'percent' ? 100 : undefined"
      step="0.01"
      dir="ltr"
      :aria-label="label"
      class="h-full min-w-0 rounded-s-lg border-0 bg-transparent px-2 focus:outline-none"
      :class="size === 'sm' ? 'w-16 text-xs' : 'w-20 text-sm'"
    />
    <div class="flex h-full border-s border-line p-0.5" role="radiogroup" :aria-label="t('pos.discount_in')">
      <button
        v-for="m in ['amount', 'percent'] as const"
        :key="m"
        type="button"
        role="radio"
        :aria-checked="mode === m"
        class="rounded-md px-2 font-medium"
        :class="[size === 'sm' ? 'text-[11px]' : 'text-xs', mode === m ? 'bg-primary text-white' : 'text-muted hover:text-ink']"
        @click="setMode(m)"
      >
        {{ m === 'amount' ? t('pos.sar') : '%' }}
      </button>
    </div>
  </div>
</template>
