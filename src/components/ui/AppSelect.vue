<script setup lang="ts" generic="T extends string | number | null">
import { useId } from 'vue'
import AppField from './AppField.vue'
import { useFieldError } from '@/composables/useFieldError'

defineOptions({ inheritAttrs: false })

const model = defineModel<T>()

const props = defineProps<{
  options: { value: T; label: string }[]
  label?: string
  error?: string
  hint?: string
  required?: boolean
  placeholder?: string
}>()

const shownError = useFieldError(() => props.error, model)

const id = useId()
</script>

<template>
  <AppField :label="label" :for="id" :error="shownError" :hint="hint" :required="required">
    <select
      :id="id"
      v-model="model"
      v-bind="$attrs"
      :required="required"
      :aria-invalid="!!shownError"
      class="h-10 w-full rounded-lg border bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
      :class="shownError ? 'border-danger' : 'border-line'"
    >
      <option v-if="placeholder" :value="null">{{ placeholder }}</option>
      <option v-for="option in options" :key="String(option.value)" :value="option.value">{{ option.label }}</option>
    </select>
  </AppField>
</template>
