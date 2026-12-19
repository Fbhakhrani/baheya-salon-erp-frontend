<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useFormat } from '@/composables/useFormat'

/** Money put on the chosen client's wallet, sold like any other line. */
defineProps<{ hasClient: boolean; balance: string | number | null }>()

const emit = defineEmits<{ add: [amount: number] }>()

const { t } = useI18n()
const format = useFormat()

const amount = ref<number | null>(null)

function add(): void {
  if (!amount.value || amount.value <= 0) return
  emit('add', amount.value)
  amount.value = null
}
</script>

<template>
  <div class="max-w-sm p-4">
    <p v-if="!hasClient" class="text-sm text-muted">{{ t('pos.choose_client_for_wallet') }}</p>
    <template v-else>
      <p class="mb-3 text-sm">{{ t('pos.wallet_balance', { amount: format.money(balance ?? 0) }) }}</p>
      <label class="mb-1.5 block text-sm font-medium text-ink-soft" for="top-up">{{ t('pos.top_up_amount') }}</label>
      <div class="flex gap-2">
        <input
          id="top-up"
          v-model.number="amount"
          type="number"
          min="1"
          step="1"
          dir="ltr"
          class="h-10 w-40 rounded-lg border border-line px-3 text-sm"
        />
        <AppButton :disabled="!amount" @click="add">{{ t('pos.add') }}</AppButton>
      </div>
      <div class="mt-2 flex gap-2">
        <button
          v-for="v in [100, 200, 500, 1000]"
          :key="v"
          type="button"
          class="rounded-full border border-line px-3 py-1 text-xs"
          @click="amount = v"
        >
          {{ v }}
        </button>
      </div>
      <p class="mt-3 text-xs text-muted">{{ t('pos.top_up_hint') }}</p>
    </template>
  </div>
</template>
