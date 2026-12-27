<script setup lang="ts">
import { Copy } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

const lot = defineModel<string>('lot', { required: true })
const expiry = defineModel<string>('expiry', { required: true })
/**
 * The lot number and expiry date of a receipt line, as printed on the goods; and a button to
 * add another line for the same product in a second lot.
 */
defineProps<{ lotError?: string; expiryError?: string; canSplit?: boolean }>()
const emit = defineEmits<{ split: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <input
      v-model="lot"
      type="text"
      maxlength="60"
      dir="ltr"
      class="h-9 w-36 rounded-lg border border-line px-2 font-mono text-xs"
      :placeholder="t('lots.number')"
      :aria-label="t('lots.number')"
      :class="{ 'border-danger': lotError }"
    />
    <input
      v-model="expiry"
      type="date"
      dir="ltr"
      class="h-9 w-36 rounded-lg border border-line px-2 text-xs"
      :aria-label="t('lots.expires_on')"
      :class="{ 'border-danger': expiryError }"
    />
    <span v-if="lotError || expiryError" class="text-xs text-danger">{{ lotError || expiryError }}</span>
    <button
      v-if="canSplit"
      type="button"
      class="inline-flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline"
      @click="emit('split')"
    >
      <Copy class="size-3.5" />{{ t('lots.another_lot') }}
    </button>
  </div>
</template>
