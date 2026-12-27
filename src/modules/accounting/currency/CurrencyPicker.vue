<script setup lang="ts">
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { BASE, useCurrencies } from '.'

/**
 * A document's currency and exchange rate (SAR per unit). Choosing a currency brings its current
 * rate; the rate can then be changed (an old order entered late keeps the rate of its day).
 */
const currency = defineModel<string>('currency', { default: 'SAR' })
const rate = defineModel<string>('rate', { default: '1' })
const props = defineProps<{ disabled?: boolean; lockCurrency?: boolean; errors?: Record<string, string> }>()

const { t, locale } = useI18n()
const { currencies, rateOf } = useCurrencies()
const options = computed(() =>
  currencies.value
    .filter((c) => c.is_active || c.code === currency.value)
    .map((c) => ({ value: c.code, label: `${c.code} · ${locale.value === 'ar' ? c.name_ar : c.name_en}` })),
)
watch(currency, (code, before) => {
  if (before !== undefined && code !== before) rate.value = rateOf(code)
})
</script>

<template>
  <AppSelect
    v-model="currency"
    :label="t('currency.currency')"
    :options="options.length ? options : [{ value: BASE, label: BASE }]"
    :error="props.errors?.currency"
    :disabled="disabled || lockCurrency"
  />
  <AppInput
    v-if="currency !== BASE"
    v-model="rate"
    type="number"
    step="0.00000001"
    min="0"
    :label="t('currency.rate_label', { code: currency })"
    :error="props.errors?.exchange_rate"
    :disabled="disabled"
  />
</template>
