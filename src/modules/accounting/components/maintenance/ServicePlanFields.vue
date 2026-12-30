<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppInput from '@/components/ui/AppInput.vue'

/** What a service plan asks: what is done, how often, and when it is next due. */
const form = defineModel<{ title: string; every_months: string; next_due_on: string }>({ required: true })
defineProps<{ errors: Record<string, string> }>()
const { t } = useI18n()
</script>

<template>
  <AppInput
    v-model="form.title"
    :label="t('maintenance.plans.title')"
    :hint="t('maintenance.plans.title_hint')"
    :error="errors.title"
    required
  />
  <div class="grid gap-4 sm:grid-cols-2">
    <AppInput
      v-model="form.every_months"
      type="number"
      min="1"
      max="120"
      dir="ltr"
      :label="t('maintenance.plans.every_months')"
      :error="errors.every_months"
      required
    />
    <AppInput v-model="form.next_due_on" type="date" :label="t('maintenance.plans.next_due_on')" :error="errors.next_due_on" required />
  </div>
  <p class="text-xs text-muted">{{ t('maintenance.plans.notice') }}</p>
</template>
