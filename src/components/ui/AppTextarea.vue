<script setup lang="ts">
import { useId } from 'vue'
import AppField from './AppField.vue'

defineOptions({ inheritAttrs: false })

const model = defineModel<string | null>()

defineProps<{ label?: string; error?: string; hint?: string; rows?: number }>()

const id = useId()
</script>

<template>
  <AppField :label="label" :for="id" :error="error" :hint="hint">
    <textarea
      :id="id"
      v-model="model"
      v-bind="$attrs"
      :rows="rows ?? 3"
      class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-subtle focus:border-primary focus:outline-none"
      :class="error ? 'border-danger' : 'border-line'"
    />
  </AppField>
</template>
