<script setup lang="ts">
import { Gift, X } from 'lucide-vue-next'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { posApi } from '@/modules/pos/api'
import type { GiftCard } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

/**
 * Enter a gift card's code to use it in this sale: an amount card becomes a way to pay, a
 * services card lists its sessions left to put in the cart.
 */
const cards = defineModel<GiftCard[]>({ default: () => [] })
const props = defineProps<{ usedItems: Record<string, number> }>()
const emit = defineEmits<{ useItem: [card: GiftCard, item: NonNullable<GiftCard['items']>[number]] }>()

const { t } = useI18n()
const format = useFormat()

/** Sessions of a services card still to use, after those already in this cart. */
const left = (item: NonNullable<GiftCard['items']>[number]): number => item.remaining - (props.usedItems[item.id] ?? 0)
/** Nothing left on it: an amount card with no balance, or a services card with every session used. */
const usedUp = (card: GiftCard): boolean =>
  card.type === 'value' ? Number(card.balance ?? 0) <= 0 : (card.items ?? []).every((item) => left(item) <= 0)
const code = ref('')
const error = ref('')
const loading = ref(false)

async function find(): Promise<void> {
  if (!code.value.trim()) return
  loading.value = true
  error.value = ''
  try {
    const card = await posApi.giftCard(code.value)
    if (card.status !== 'active') error.value = t(`gift.statuses_long.${card.status}`, { date: card.expires_on })
    else if (!cards.value.some((c) => c.id === card.id)) cards.value = [...cards.value, card]
    code.value = ''
  } catch (e) {
    error.value = errorMessage(e, t('gift.not_found'))
  } finally {
    loading.value = false
  }
}

const local = useLocalName()
</script>

<template>
  <div>
    <form class="flex gap-2" @submit.prevent="find">
      <div class="relative min-w-0 flex-1">
        <Gift class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          v-model="code"
          dir="ltr"
          class="h-9 w-full rounded-lg border border-line ps-9 pe-3 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case"
          :placeholder="t('gift.enter_code')"
          :aria-label="t('gift.enter_code')"
        />
      </div>
      <button type="submit" class="h-9 rounded-lg border border-line px-3 text-sm hover:bg-surface-muted" :disabled="loading">
        {{ t('gift.use') }}
      </button>
    </form>
    <p v-if="error" class="mt-1 text-xs text-danger" role="alert">{{ error }}</p>

    <ul v-if="cards.length" class="mt-2 flex flex-col gap-2">
      <li
        v-for="card in cards"
        :key="card.id"
        class="rounded-lg border px-3 py-2 text-sm"
        :class="usedUp(card) ? 'border-danger/40 bg-danger-soft' : 'border-success/40 bg-success-soft'"
        :data-test="usedUp(card) ? 'gift-card-used-up' : 'gift-card-found'"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-xs font-semibold">{{ card.code }}</span>
          <span v-if="card.type === 'value'" class="text-xs">{{ t('gift.left', { amount: format.money(card.balance ?? 0) }) }}</span>
          <button
            type="button"
            class="grid size-6 place-items-center rounded text-muted hover:text-ink"
            :aria-label="t('common.clear')"
            @click="cards = cards.filter((c) => c.id !== card.id)"
          >
            <X class="size-3.5" />
          </button>
        </div>
        <p v-if="card.type === 'value'" class="text-xs text-muted">{{ t('gift.pay_with_hint') }}</p>
        <ul v-else class="mt-1 flex flex-col gap-1">
          <li v-for="item in card.items" :key="item.id" class="flex items-center justify-between gap-2 text-xs">
            <span :class="left(item) <= 0 ? 'font-medium text-danger' : ''"
              >{{ local(item.service) }} · {{ t('gift.sessions_left', { n: left(item) }) }}</span
            >
            <button
              type="button"
              class="rounded border border-success/40 bg-surface px-2 py-0.5 font-medium text-success hover:border-success disabled:opacity-40"
              :disabled="left(item) <= 0"
              @click="emit('useItem', card, item)"
            >
              {{ t('gift.use') }}
            </button>
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>
