<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** A colour that may be unset: shows "Not set" instead of the browser's black default. */
const model = defineModel<string | null>({ default: null })
defineProps<{ label: string }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex items-center gap-3 text-sm text-ink-soft">
    <span>{{ label }}</span>
    <label
      class="relative grid size-8 cursor-pointer place-items-center overflow-hidden rounded-md border border-line"
      :class="{ 'border-dashed': !model }"
    >
      <span class="absolute inset-0" :style="{ background: model ?? 'transparent' }" />
      <input
        type="color"
        class="absolute inset-0 cursor-pointer opacity-0"
        :value="model ?? '#c8102e'"
        :aria-label="label"
        @input="model = ($event.target as HTMLInputElement).value"
      />
    </label>
    <span v-if="!model" class="text-xs text-muted">{{ t('common.not_set') }}</span>
    <button v-else type="button" class="text-xs text-muted hover:underline" @click="model = null">{{ t('common.clear') }}</button>
  </div>
</template>
