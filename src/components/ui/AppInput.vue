<script setup lang="ts">
import { useId } from 'vue'
import AppField from './AppField.vue'
import { useFieldError } from '@/composables/useFieldError'

defineOptions({ inheritAttrs: false })

const model = defineModel<string | number | null>()

const props = defineProps<{
  label?: string
  error?: string
  hint?: string
  required?: boolean
  type?: string
  dir?: 'ltr' | 'rtl' | 'auto'
}>()

const shownError = useFieldError(() => props.error, model)

const id = useId()
</script>

<template>
  <AppField :label="label" :for="id" :error="shownError" :hint="hint" :required="required">
    <input
      :id="id"
      v-model="model"
      v-bind="$attrs"
      :type="type ?? 'text'"
      :dir="dir"
      :required="required"
      :aria-invalid="!!shownError"
      class="h-10 w-full rounded-lg border bg-surface px-3 text-sm text-ink placeholder:text-subtle focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:border-dashed disabled:bg-surface-muted disabled:text-ink-soft"
      :class="shownError ? 'border-danger' : 'border-line'"
    />
  </AppField>
</template>
