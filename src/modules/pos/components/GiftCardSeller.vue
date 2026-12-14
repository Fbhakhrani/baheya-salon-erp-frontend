<script setup lang="ts">
import { Gift, Plus, Trash2 } from 'lucide-vue-next'
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormat } from '@/composables/useFormat'
import type { GiftSpec } from '@/modules/pos/cart'
import type { PosCatalog } from '@/types/api'

/**
 * Sells a gift card: an amount to spend on anything (VAT when spent) or a gift of chosen
 * services (VAT now), for someone, with a message and an expiry date.
 */
const props = defineProps<{ services: PosCatalog['services']; months: number }>()
const emit = defineEmits<{ add: [spec: GiftSpec, price: number] }>()

const { t, locale } = useI18n()
const format = useFormat()

const defaultExpiry = () => {
  if (!props.months) return ''
  const d = new Date()
  d.setMonth(d.getMonth() + props.months)
  return d.toISOString().slice(0, 10)
}

interface SellForm {
  type: 'value' | 'services'
  amount: number | null
  services: { service_id: string; quantity: number }[]
  pick: string
  recipient_name: string
  recipient_mobile: string
  message: string
  expires_on: string
}
const form = reactive<SellForm>({
  type: 'value',
  amount: null,
  services: [],
  pick: '',
  recipient_name: '',
  recipient_mobile: '',
  message: '',
  expires_on: defaultExpiry(),
})

const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const byId = computed(() => new Map(props.services.map((s) => [s.id, s])))
const servicesTotal = computed(() =>
  form.services.reduce((sum, s) => sum + Number(byId.value.get(s.service_id)?.price ?? 0) * s.quantity, 0),
)
const price = computed(() => (form.type === 'value' ? Number(form.amount) || 0 : servicesTotal.value))

function addService(): void {
  if (!form.pick) return
  const existing = form.services.find((s) => s.service_id === form.pick)
  if (existing) existing.quantity++
  else form.services.push({ service_id: form.pick, quantity: 1 })
  form.pick = ''
}

function add(): void {
  if (price.value <= 0) return
  const spec: GiftSpec = {
    type: form.type,
    recipient_name: form.recipient_name || null,
    recipient_mobile: form.recipient_mobile || null,
    message: form.message || null,
    expires_on: form.expires_on || null,
    ...(form.type === 'value'
      ? { amount: Number(form.amount) }
      : {
          services: form.services.map((s) => {
            const service = byId.value.get(s.service_id)!
            return { ...s, name_en: service.name_en, name_ar: service.name_ar }
          }),
        }),
  }
  emit('add', spec, price.value)
  Object.assign(form, { amount: null, services: [], recipient_name: '', recipient_mobile: '', message: '', expires_on: defaultExpiry() })
}
</script>

<template>
  <div class="grid max-w-2xl gap-4 p-4">
    <div class="flex gap-2" role="radiogroup" :aria-label="t('gift.kind')">
      <button
        v-for="type in ['value', 'services'] as const"
        :key="type"
        type="button"
        role="radio"
        :aria-checked="form.type === type"
        class="flex-1 rounded-lg border p-3 text-start"
        :class="form.type === type ? 'border-primary bg-primary-soft' : 'border-line'"
        @click="form.type = type"
      >
        <span class="block text-sm font-medium text-ink">{{ t(`gift.types.${type}`) }}</span>
        <span class="block text-xs text-muted">{{ t(`gift.types_hint.${type}`) }}</span>
      </button>
    </div>

    <div v-if="form.type === 'value'">
      <AppInput v-model.number="form.amount" type="number" dir="ltr" :label="t('gift.amount')" />
      <div class="mt-2 flex flex-wrap gap-2">
        <button
          v-for="v in [100, 200, 300, 500, 1000]"
          :key="v"
          type="button"
          class="rounded-full border border-line px-3 py-1 text-xs hover:border-primary"
          @click="form.amount = v"
        >
          {{ format.money(v) }}
        </button>
      </div>
    </div>
    <div v-else>
      <label for="gift-service" class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('gift.services') }}</label>
      <div class="flex gap-2">
        <select id="gift-service" v-model="form.pick" class="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm">
          <option value="" disabled>{{ t('bookings.choose_service') }}</option>
          <option v-for="s in services" :key="s.id" :value="s.id">{{ local(s) }} · {{ format.money(s.price) }}</option>
        </select>
        <AppButton :icon="Plus" :disabled="!form.pick" @click="addService">{{ t('pos.add') }}</AppButton>
      </div>
      <ul v-if="form.services.length" class="mt-2 divide-y divide-line rounded-lg border border-line">
        <li v-for="(s, i) in form.services" :key="s.service_id" class="flex items-center gap-3 px-3 py-2 text-sm">
          <span class="flex-1">{{ byId.get(s.service_id) ? local(byId.get(s.service_id)!) : '' }}</span>
          <input
            v-model.number="s.quantity"
            type="number"
            min="1"
            max="50"
            dir="ltr"
            class="h-8 w-16 rounded-lg border border-line px-2"
            :aria-label="t('pos.qty')"
          />
          <span class="w-24 text-end">{{ format.money(Number(byId.get(s.service_id)?.price ?? 0) * s.quantity) }}</span>
          <button
            type="button"
            class="grid size-8 place-items-center rounded-lg text-subtle hover:text-danger"
            :aria-label="t('common.delete')"
            @click="form.services.splice(i, 1)"
          >
            <Trash2 class="size-4" />
          </button>
        </li>
      </ul>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <AppInput v-model="form.recipient_name" :label="t('gift.recipient')" />
      <AppInput v-model="form.recipient_mobile" type="tel" dir="ltr" :label="t('gift.recipient_mobile')" />
      <AppInput v-model="form.message" class="sm:col-span-2" :label="t('gift.message')" />
      <AppInput v-model="form.expires_on" type="date" :label="t('gift.expires_on')" :hint="months ? '' : t('gift.no_expiry_hint')" />
    </div>

    <div class="flex items-center justify-between">
      <p class="text-xs text-muted">{{ form.type === 'value' ? t('gift.vat_value') : t('gift.vat_services') }}</p>
      <AppButton variant="primary" :icon="Gift" :disabled="price <= 0" @click="add">{{
        t('gift.add_to_cart', { amount: format.money(price) })
      }}</AppButton>
    </div>
  </div>
</template>
