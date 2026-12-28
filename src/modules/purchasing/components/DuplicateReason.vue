<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppTextarea from '@/components/ui/AppTextarea.vue'

/**
 * Shown when a payment looks like one already made (the same amount to the same supplier within a
 * week, or the same reference): the server's message, and the reason the payment goes ahead.
 * Used wherever a supplier is paid: Pay supplier, a payment on a bill, a bill entered as paid.
 */
const model = defineModel<string>({ required: true })
defineProps<{ error?: string }>()

const { t } = useI18n()
</script>

<template>
  <div v-if="error || model" class="rounded-lg bg-warning-soft p-3" role="alert" data-test="duplicate-reason">
    <p class="mb-2 text-sm text-warning">{{ error || t('purchasing.payments.duplicate_hint') }}</p>
    <AppTextarea v-model="model" :label="t('purchasing.payments.duplicate_reason')" required :rows="2" />
  </div>
</template>
