<script setup lang="ts">
import { TicketPercent, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useLocalName } from '@/composables/useLocalName'

/** The code being typed. */
const input = defineModel<string>('input', { required: true })

/** Why the voucher was refused. */
const error = defineModel<string>('error', { required: true })

/** The cart's discount voucher: the code kept on the cart, or a box to enter one. */
defineProps<{
  /** The voucher on the cart. */
  code: string | null
  /** What the quote says the voucher is. */
  info?: { name_en: string; name_ar: string | null } | null
  checking: boolean
}>()

const emit = defineEmits<{ apply: []; remove: [] }>()
const { t } = useI18n()
const local = useLocalName()
</script>

<template>
  <div>
    <div v-if="code" class="flex items-center justify-between gap-2 rounded-lg border border-success/40 bg-success-soft px-3 py-2 text-sm">
      <span class="flex min-w-0 items-center gap-2">
        <TicketPercent class="size-4 shrink-0 text-success" />
        <span class="font-mono font-semibold tracking-wide" dir="ltr">{{ code }}</span>
        <span v-if="info" class="truncate text-xs text-muted">{{ local(info) }}</span>
      </span>
      <button
        type="button"
        class="grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger"
        :aria-label="t('pos.voucher_remove')"
        @click="emit('remove')"
      >
        <X class="size-4" />
      </button>
    </div>
    <form v-else class="flex gap-2" @submit.prevent="emit('apply')">
      <div class="relative min-w-0 flex-1">
        <TicketPercent class="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          v-model="input"
          dir="ltr"
          class="h-9 w-full rounded-lg border border-line bg-surface ps-8 pe-2 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case"
          :class="error ? 'border-danger' : ''"
          :placeholder="t('pos.voucher_code')"
          :aria-label="t('pos.voucher_code')"
          :aria-invalid="!!error"
          @input="error = ''"
        />
      </div>
      <AppButton type="submit" :loading="checking" :disabled="!input.trim()">{{ t('pos.voucher_apply') }}</AppButton>
    </form>
    <p v-if="error" class="mt-1 text-xs text-danger" role="alert">{{ error }}</p>
  </div>
</template>
