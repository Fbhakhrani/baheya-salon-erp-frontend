<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'

/** The cart's totals: what gift cards, package sessions, offers, the voucher and discounts took off, VAT and the total. */
defineProps<{
  totals: {
    covered: number
    coveredByPackages?: number
    offers: number
    voucher: number
    discount: number
    net: number
    vat: number
    total: number
  }
  vatRate: number
  voucher: string | null
}>()

const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <dl class="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
    <template v-if="totals.covered - (totals.coveredByPackages ?? 0) > 0">
      <dt class="text-muted">{{ t('gift.paid_by_card') }}</dt>
      <dd class="text-end">−{{ format.money(totals.covered - (totals.coveredByPackages ?? 0)) }}</dd>
    </template>
    <template v-if="(totals.coveredByPackages ?? 0) > 0">
      <dt class="text-muted">{{ t('pos.package_session') }}</dt>
      <dd class="text-end">−{{ format.money(totals.coveredByPackages ?? 0) }}</dd>
    </template>
    <template v-if="totals.offers > 0">
      <dt class="text-muted">{{ t('offers.offers') }}</dt>
      <dd class="text-end text-success">−{{ format.money(totals.offers) }}</dd>
    </template>
    <template v-if="totals.voucher > 0">
      <dt class="text-muted">{{ t('pos.voucher', { code: voucher }) }}</dt>
      <dd class="text-end text-success">−{{ format.money(totals.voucher) }}</dd>
    </template>
    <template v-if="totals.discount > 0">
      <dt class="text-muted">{{ t('pos.discount') }}</dt>
      <dd class="text-end">−{{ format.money(totals.discount) }}</dd>
    </template>
    <dt class="text-muted">{{ t('pos.total_excl_vat') }}</dt>
    <dd class="text-end">{{ format.money(totals.net) }}</dd>
    <dt class="text-muted">{{ t('pos.vat', { rate: vatRate }) }}</dt>
    <dd class="text-end">{{ format.money(totals.vat) }}</dd>
    <dt class="text-base font-semibold">{{ t('pos.total') }}</dt>
    <dd class="text-end text-xl font-bold">{{ format.money(totals.total) }}</dd>
  </dl>
</template>
