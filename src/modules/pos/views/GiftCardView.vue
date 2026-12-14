<script setup lang="ts">
import { CalendarClock, Printer } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { posApi } from '@/modules/pos/api'
import { giftStatusTone } from '@/modules/pos/giftCards'
import type { GiftCard } from '@/types/api'

/** One gift card: what is left, who it is for, its history; print it or change its expiry. */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const toast = useToast()
const format = useFormat()

const card = ref<GiftCard | null>(null)
const extending = ref(false)
const expiry = ref('')
const note = ref('')
const error = ref('')

onMounted(async () => (card.value = await posApi.giftCardById(props.id)))

const local = (item: { name_en: string; name_ar: string | null } | null) =>
  item ? (locale.value === 'ar' && item.name_ar) || item.name_en : ''
const buyer = computed(() =>
  card.value?.client ? local({ name_en: card.value.client.full_name, name_ar: card.value.client.full_name_ar }) : '—',
)

function print(): void {
  window.open(router.resolve({ name: 'gift-card.print', params: { id: props.id } }).href, '_blank', 'width=520,height=420')
}

async function saveExpiry(): Promise<void> {
  error.value = ''
  try {
    card.value = await posApi.extendGiftCard(props.id, expiry.value || null, note.value || null)
    extending.value = false
    toast.success(t('gift.expiry_saved'))
  } catch (e) {
    error.value = errorMessage(e, t('common.something_wrong'))
  }
}
</script>

<template>
  <div v-if="card">
    <PageHeader :title="card.code" :subtitle="t(`gift.types.${card.type}`)">
      <template #actions>
        <AppButton :to="{ name: 'gift-cards' }">{{ t('common.back') }}</AppButton>
        <AppButton
          v-if="session.can('gift_cards.manage') && !card.voided_at"
          :icon="CalendarClock"
          @click="((expiry = card.expires_on ?? ''), (note = ''), (extending = true))"
          >{{ t('gift.change_expiry') }}</AppButton
        >
        <AppButton variant="primary" :icon="Printer" @click="print">{{ t('gift.print_card') }}</AppButton>
      </template>
    </PageHeader>

    <div class="grid gap-6 lg:grid-cols-3">
      <AppCard :title="t('gift.details')">
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt class="text-muted">{{ t('common.status') }}</dt>
          <dd>
            <AppBadge :tone="giftStatusTone[card.status]">{{ t(`gift.statuses.${card.status}`) }}</AppBadge>
          </dd>
          <dt class="text-muted">{{ t('gift.value') }}</dt>
          <dd>{{ format.money(card.amount) }}</dd>
          <template v-if="card.type === 'value'">
            <dt class="text-muted">{{ t('gift.left_short') }}</dt>
            <dd class="font-semibold">{{ format.money(card.balance ?? 0) }}</dd>
          </template>
          <dt class="text-muted">{{ t('gift.expires_on') }}</dt>
          <dd>{{ card.expires_on ? format.date(card.expires_on) : t('gift.never') }}</dd>
          <dt class="text-muted">{{ t('gift.bought_by') }}</dt>
          <dd>{{ buyer }}</dd>
          <template v-if="card.recipient_name || card.recipient_mobile">
            <dt class="text-muted">{{ t('gift.recipient') }}</dt>
            <dd>
              {{ card.recipient_name }}
              <span v-if="card.recipient_mobile" dir="ltr" class="text-muted">{{ format.phone(card.recipient_mobile) }}</span>
            </dd>
          </template>
          <template v-if="card.message">
            <dt class="text-muted">{{ t('gift.message') }}</dt>
            <dd class="italic" dir="auto">{{ card.message }}</dd>
          </template>
          <dt class="text-muted">{{ t('gift.sold_at') }}</dt>
          <dd>{{ card.branch ? local(card.branch) : '' }} · {{ format.date(card.created_at) }}</dd>
        </dl>
        <ul v-if="card.items?.length" class="mt-4 divide-y divide-line rounded-lg border border-line text-sm">
          <li v-for="item in card.items" :key="item.id" class="flex justify-between px-3 py-2">
            <span>{{ local(item.service) }}</span><span class="text-muted">{{
              t('gift.used_of', { used: item.used, total: item.quantity })
            }}</span>
          </li>
        </ul>
      </AppCard>

      <AppCard :title="t('gift.history')" :padded="false" class="lg:col-span-2">
        <table class="w-full text-sm">
          <tbody>
            <tr v-for="m in card.moves" :key="m.id" class="border-b border-line last:border-0">
              <td class="px-5 py-2.5 whitespace-nowrap text-muted">{{ format.date(m.created_at) }}</td>
              <td class="px-3 py-2.5">
                {{ t(`gift.moves.${m.kind}`) }}
                <span v-if="m.service" class="text-muted"> · {{ local(m.service) }}</span>
                <span v-if="m.note" class="text-muted"> · {{ m.note }}</span>
              </td>
              <td class="px-3 py-2.5">
                <RouterLink
                  v-if="m.invoice"
                  :to="{ name: 'invoice', params: { id: m.invoice.id } }"
                  class="font-mono text-xs text-primary hover:underline"
                  >{{ m.invoice.code }}</RouterLink
                >
              </td>
              <td class="px-5 py-2.5 text-end" dir="ltr">
                <template v-if="m.amount !== null">{{ format.money(m.amount) }}</template>
                <template v-else-if="m.quantity !== null">{{ m.quantity > 0 ? '+' : '' }}{{ m.quantity }}</template>
              </td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>

    <AppDialog v-model:open="extending" :title="t('gift.change_expiry')">
      <div class="grid gap-4">
        <AppInput v-model="expiry" type="date" :label="t('gift.expires_on')" :hint="t('gift.empty_never')" />
        <AppInput v-model="note" :label="t('gift.reason')" />
        <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
      </div>
      <template #footer>
        <AppButton @click="extending = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" @click="saveExpiry">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
