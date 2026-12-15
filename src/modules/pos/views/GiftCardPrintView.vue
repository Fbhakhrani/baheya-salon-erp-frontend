<script setup lang="ts">
import QRCode from 'qrcode'
import { nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { posApi } from '@/modules/pos/api'
import type { GiftCard } from '@/types/api'

/** The gift card to hand over: who it is for, the message, what it gives, the code as text and QR. */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const session = useSession()
const card = ref<GiftCard | null>(null)
const qr = ref('')

onMounted(async () => {
  card.value = await posApi.giftCardById(props.id)
  qr.value = await QRCode.toDataURL(card.value.code, { margin: 1, width: 160 })
  await nextTick()
  window.setTimeout(() => window.print(), 400)
})

const local = (item: { name_en: string; name_ar: string | null } | null) =>
  item ? (locale.value === 'ar' && item.name_ar) || item.name_en : ''
</script>

<template>
  <main v-if="card" class="grid min-h-screen place-items-center bg-white p-4">
    <article class="w-[85.6mm] rounded-2xl border-2 border-ink p-5 text-center text-ink">
      <img src="/brand/baheya-wordmark.svg" :alt="session.companyName($i18n.locale)" class="mx-auto h-7" />
      <h1 class="mt-1 text-2xl font-bold">{{ t('gift.card_title') }}</h1>
      <p v-if="card.recipient_name" class="mt-2 text-sm">{{ t('gift.for', { name: card.recipient_name }) }}</p>
      <p v-if="card.message" class="mt-1 text-sm italic" dir="auto">{{ card.message }}</p>
      <p v-if="card.type === 'value'" class="mt-3 text-3xl font-bold">{{ format.money(card.amount) }}</p>
      <ul v-else class="mt-3 text-sm">
        <li v-for="item in card.items" :key="item.id">{{ local(item.service) }} × {{ item.quantity }}</li>
      </ul>
      <img v-if="qr" :src="qr" alt="" class="mx-auto mt-3 size-28" />
      <p class="mt-1 font-mono text-lg font-semibold tracking-wider" dir="ltr">{{ card.code }}</p>
      <p v-if="card.expires_on" class="mt-1 text-xs text-muted">{{ t('gift.valid_until', { date: format.date(card.expires_on) }) }}</p>
    </article>
  </main>
</template>
