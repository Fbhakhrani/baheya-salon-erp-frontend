<script setup lang="ts">
import { CalendarClock, Gift, Layers, Lock, Minus, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useFormat } from '@/composables/useFormat'
import { useLocalName } from '@/composables/useLocalName'
import type { CartLine } from '@/modules/pos/cart'
import DiscountInput from '@/modules/pos/components/DiscountInput.vue'
import type { LineRow } from '@/modules/pos/composables/useCartQuote'

/** What a cart line can be changed to from its own row. */
export type CartLinePatch = Partial<Pick<CartLine, 'staffId' | 'quantity' | 'discount' | 'discountMode'>>

/**
 * One line of the till's cart: what it is and how it is paid for, its price after offers, and
 * its staff member, quantity and discount. Changes go back to the cart through "change".
 */
defineProps<{
  line: CartLine
  row?: LineRow
  /** Its booked time is held for this till. */
  held: boolean
  bookingLabel: string
  /** Who can do the service. */
  staff: { id: string; name_en: string; name_ar: string | null }[]
  canDiscount: boolean
  /** On a deal, membership, bundle, package or voucher: no other discount. */
  onOffer: boolean
  bookingMode: 'appointment' | 'walk_in'
}>()

const emit = defineEmits<{
  change: [patch: CartLinePatch]
  'edit-booking': [walkIn?: boolean]
  'release-package': []
  'release-gift': []
  remove: []
}>()

const { t } = useI18n()
const format = useFormat()
const local = useLocalName()

const change = (patch: CartLinePatch) => emit('change', patch)
</script>

<template>
  <li class="px-4 py-3">
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="text-sm font-medium text-ink">{{ local(line) }}</p>
        <p v-if="line.note" class="text-xs text-muted" dir="auto">{{ line.note }}</p>
        <p v-if="line.booking" class="mt-0.5 flex items-center gap-1 text-xs text-primary">
          <CalendarClock class="size-3" /> {{ bookingLabel }}
          <span
            v-if="held"
            class="ms-1 inline-flex items-center gap-0.5 rounded bg-success-soft px-1 text-[10px] font-medium text-success"
            :title="t('pos.drafts.held_hint')"
            ><Lock class="size-2.5" />{{ t('pos.drafts.held') }}</span
          >
        </p>

        <p v-else-if="line.kind === 'service' && !line.appointmentLineId" class="mt-0.5 text-xs text-muted">
          {{ t('pos.booking.walk_in_line') }}
        </p>
        <p v-if="line.holdLost" class="mt-0.5 flex items-center gap-1 text-xs font-medium text-danger">
          {{ t('pos.drafts.time_lost') }}
          <button type="button" class="underline" @click="emit('edit-booking')">{{ t('pos.drafts.choose_again') }}</button>
        </p>
        <p v-if="line.bundleName" class="mt-0.5 flex items-center gap-1 text-xs text-info">
          <Layers class="size-3" /> {{ t('offers.in_bundle', { name: local(line.bundleName) }) }}
        </p>
        <p v-if="line.packageName" class="mt-0.5 flex items-center gap-1 text-xs text-info">
          <Layers class="size-3" /> {{ t('offers.paid_by_package', { name: line.packageName }) }}
          <button type="button" class="underline" @click="emit('release-package')">{{ t('gift.dont_use') }}</button>
        </p>
        <p v-if="line.giftCode" class="mt-0.5 flex items-center gap-1 text-xs text-brand">
          <Gift class="size-3" /> {{ t('gift.paid_by', { code: line.giftCode }) }}
          <button type="button" class="underline" @click="emit('release-gift')">{{ t('gift.dont_use') }}</button>
        </p>
      </div>
      <div class="text-end">
        <p class="text-sm font-semibold">{{ format.money(row?.total ?? 0) }}</p>
        <p v-if="row?.label && row?.source !== 'package'" class="text-xs text-success">
          {{ row?.label }}
        </p>
        <p v-if="(row?.discount ?? 0) > 0" class="text-xs text-muted line-through">
          {{ format.money(row?.gross ?? 0) }}
        </p>
      </div>
    </div>
    <div class="mt-2 flex flex-wrap items-center gap-2">
      <AppButton v-if="line.booking" size="sm" :icon="Pencil" @click="emit('edit-booking')">{{ t('pos.booking.change') }}</AppButton>
      <AppButton
        v-else-if="line.bundleKey && line.kind === 'service' && bookingMode === 'appointment'"
        size="sm"
        variant="primary"
        :icon="CalendarClock"
        @click="emit('edit-booking', false)"
        >{{ t('offers.choose_time') }}</AppButton
      >
      <select
        v-else-if="line.kind === 'service' && !line.appointmentLineId"
        :value="line.staffId ?? ''"
        class="h-8 rounded-lg border border-line bg-surface px-2 text-xs"
        :aria-label="t('bookings.staff')"
        @change="change({ staffId: ($event.target as HTMLSelectElement).value || null })"
      >
        <option value="">{{ t('bookings.any_staff') }}</option>
        <option v-for="s in staff" :key="s.id" :value="s.id">{{ local(s) }}</option>
      </select>
      <div v-if="line.kind === 'product' && !line.bundleKey" class="flex items-center rounded-lg border border-line">
        <button
          type="button"
          class="grid size-8 place-items-center"
          :aria-label="t('pos.less')"
          @click="change({ quantity: Math.max(1, line.quantity - 1) })"
        >
          <Minus class="size-3.5" />
        </button>
        <span class="w-8 text-center text-sm">{{ line.quantity }}</span>
        <button
          type="button"
          class="grid size-8 place-items-center"
          :aria-label="t('pos.more')"
          @click="change({ quantity: line.quantity + 1 })"
        >
          <Plus class="size-3.5" />
        </button>
      </div>
      <div
        v-if="
          canDiscount &&
          ['service', 'product'].includes(line.kind) &&
          !line.giftCardItemId &&
          !line.clientPackageItemId &&
          !line.bundleKey &&
          !onOffer
        "
        class="flex items-center gap-1 text-xs text-muted"
      >
        {{ t('pos.discount') }}
        <DiscountInput
          :model-value="line.discount"
          :mode="line.discountMode ?? 'amount'"
          size="sm"
          :label="t('pos.line_discount', { name: local(line) })"
          @update:model-value="(v: number) => change({ discount: v })"
          @update:mode="(m: 'amount' | 'percent') => change({ discountMode: m })"
        />
      </div>
      <button
        type="button"
        class="ms-auto grid size-8 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
        :aria-label="line.bundleKey ? t('offers.remove_bundle') : t('common.delete')"
        :title="line.bundleKey ? t('offers.remove_bundle') : undefined"
        @click="emit('remove')"
      >
        <Trash2 class="size-4" />
      </button>
    </div>
    <p v-if="line.kind === 'product' && line.onHand !== undefined && line.quantity > line.onHand" class="mt-1 text-xs text-danger">
      {{ t('pos.in_stock', { n: line.onHand }) }}
    </p>
  </li>
</template>
