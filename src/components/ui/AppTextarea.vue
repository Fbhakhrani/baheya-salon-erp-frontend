<script setup lang="ts">
import { useId } from 'vue'
import AppField from './AppField.vue'
import { useFieldError } from '@/composables/useFieldError'

defineOptions({ inheritAttrs: false })

const model = defineModel<string | null>()

const props = defineProps<{ label?: string; error?: string; hint?: string; rows?: number; required?: boolean }>()

const shownError = useFieldError(() => props.error, model)

const id = useId()
</script>

<template>
  <AppField :label="label" :for="id" :error="shownError" :hint="hint" :required="required">
    <textarea
      :id="id"
      v-model="model"
      v-bind="$attrs"
      :required="required"
      :rows="rows ?? 3"
      class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-subtle focus:border-primary focus:outline-none"
      :class="shownError ? 'border-danger' : 'border-line'"
    />
  </AppField>
</template>
