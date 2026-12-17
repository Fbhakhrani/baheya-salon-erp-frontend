<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppInput from '@/components/ui/AppInput.vue'
import type { BankDetails } from '../refundsApi'

/** The client's bank, for a refund by bank transfer. */
const model = defineModel<BankDetails>({ required: true })
defineProps<{ errors?: Record<string, string> }>()
const { t } = useI18n()
</script>

<template>
  <fieldset class="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2">
    <legend class="px-1 text-sm font-medium text-ink-soft">{{ t('refunds.bank.title') }}</legend>
    <AppInput v-model="model.bank_name" :label="t('refunds.bank.bank_name')" required maxlength="80" :error="errors?.bank_name" />
    <AppInput
      v-model="model.account_holder"
      :label="t('refunds.bank.account_holder')"
      required
      maxlength="120"
      :error="errors?.account_holder"
    />
    <AppInput
      v-model="model.iban"
      :label="t('refunds.bank.iban')"
      required
      dir="ltr"
      maxlength="34"
      placeholder="SA00 0000 0000 0000 0000 0000"
      :error="errors?.iban"
    />
    <AppInput
      v-model="model.account_number"
      :label="t('refunds.bank.account_number')"
      required
      dir="ltr"
      maxlength="34"
      :error="errors?.account_number"
    />
  </fieldset>
</template>
