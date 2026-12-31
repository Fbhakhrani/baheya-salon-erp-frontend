<script setup lang="ts">
import { brand } from '@/app/brand'
import QRCode from 'qrcode'
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { clock } from '@/modules/bookings/time'
import type { Invoice, InvoiceLine } from '@/types/api'

/**
 * A simplified tax invoice (or credit note) as printed at the till: seller, VAT number, lines,
 * VAT, payments and the ZATCA QR code. Arabic and English side by side, as KSA invoices are.
 */
const props = defineProps<{ invoice: Invoice }>()

const { t, locale } = useI18n()
const format = useFormat()
const qrImage = ref('')

/** A wallet top-up alone is money held for the client: a payment receipt, not a tax invoice. */
const title = computed(() => {
  if (props.invoice.is_receipt) {
    return props.invoice.type === 'credit_note' ? 'إيصال رد مبلغ · Refund receipt' : 'إيصال استلام مبلغ · Payment receipt'
  }

  return props.invoice.type === 'credit_note' ? 'إشعار دائن · Credit note' : 'فاتورة ضريبية مبسطة · Simplified tax invoice'
})

watchEffect(() => {
  const qr = props.invoice.qr
  if (!qr) {
    qrImage.value = ''
    return
  }
  void QRCode.toDataURL(qr, { margin: 1, width: 264, errorCorrectionLevel: 'M' }).then((url) => (qrImage.value = url))
})

const zone = computed(() => props.invoice.branch?.timezone ?? 'Asia/Riyadh')
const issuedDate = computed(() => format.date(props.invoice.issued_at))
const issuedTime = computed(() => clock(props.invoice.issued_at, zone.value))
const company = computed(() => props.invoice.branch?.company ?? null)
const clientName = computed(() => {
  const c = props.invoice.client
  if (c) return (locale.value === 'ar' && c.full_name_ar) || c.full_name
  return props.invoice.guest_name
})
const lineName = (l: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && l.name_ar) || l.name_en
const money = (v: string | number) => format.money(Math.abs(Number(v)))
const qty = (v: string) => Number(Math.abs(Number(v)).toFixed(3))
/** Services paid by a gift of services, shown apart from discounts. */
const giftCovered = computed(() =>
  (props.invoice.lines ?? []).filter((l) => l.gift_card_item_id || l.client_package_item_id).reduce((s, l) => s + Number(l.discount), 0),
)
const voucherDiscount = computed(() => Number(props.invoice.voucher_discount ?? 0))
/** The line's own discount (offer, bundle, package or manual), without the voucher's share. */
const ownDiscount = (line: InvoiceLine): number => Number(line.discount) - Number(line.voucher_discount ?? 0)
const ownLabel = (line: InvoiceLine): string => line.discount_label ?? t('pos.discount')

const discountOnly = computed(() => Number(props.invoice.discount) - giftCovered.value - voucherDiscount.value)
</script>

<template>
  <article class="receipt mx-auto w-full max-w-sm bg-surface text-sm text-ink">
    <header class="text-center">
      <img :src="brand.assets.logoForPrint" alt="" class="mx-auto mb-2 h-12 max-w-[60%] object-contain" />
      <p class="text-base font-bold">{{ company?.legal_name_ar }}</p>
      <p v-if="company?.legal_name_en" class="font-semibold">{{ company.legal_name_en }}</p>
      <p class="text-xs text-muted">
        {{ invoice.branch ? `${invoice.branch.name_ar} · ${invoice.branch.name_en}` : '' }}
        <template v-if="invoice.branch?.city"> · {{ invoice.branch.city }}</template>
      </p>
      <p v-if="company?.vat_number" class="mt-1 text-xs">
        الرقم الضريبي / VAT No. <span dir="ltr">{{ company.vat_number }}</span>
      </p>
      <p v-if="company?.cr_number" class="text-xs">
        السجل التجاري / CR <span dir="ltr">{{ company.cr_number }}</span>
      </p>
      <p class="mt-3 border-y border-dashed border-line-strong py-1.5 font-bold">
        {{ title }}
      </p>
    </header>

    <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-xs">
      <dt class="text-muted">{{ t('pos.invoice_no') }}</dt>
      <dd class="text-end font-mono">{{ invoice.code }}</dd>
      <template v-if="invoice.original">
        <dt class="text-muted">{{ t('pos.for_invoice') }}</dt>
        <dd class="text-end font-mono">{{ invoice.original.code }}</dd>
      </template>
      <dt class="text-muted">{{ t('pos.date') }}</dt>
      <dd class="text-end">
        {{ issuedDate }} <span dir="ltr">{{ issuedTime }}</span>
      </dd>
      <template v-if="clientName">
        <dt class="text-muted">{{ t('pos.client') }}</dt>
        <dd class="text-end">{{ clientName }}</dd>
      </template>
      <template v-if="invoice.issued_by">
        <dt class="text-muted">{{ t('pos.cashier') }}</dt>
        <dd class="text-end">{{ invoice.issued_by }}</dd>
      </template>
    </dl>

    <table class="mt-3 w-full border-t border-dashed border-line-strong text-xs">
      <thead>
        <tr class="text-muted">
          <th class="py-1 text-start font-medium">{{ t('pos.item') }}</th>
          <th class="py-1 text-center font-medium">{{ t('pos.qty') }}</th>
          <th class="py-1 text-end font-medium">{{ t('pos.amount') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="line in invoice.lines" :key="line.id" class="align-top">
          <td class="py-1">
            {{ lineName(line) }}
            <span v-if="line.staff" class="block text-[11px] text-muted">{{
              (locale === 'ar' && line.staff.name_ar) || line.staff.name_en
            }}</span>
            <span v-if="line.gift_card_item_id" class="block text-[11px] text-muted"
              >{{ t('gift.paid_by_card') }} −{{ money(line.discount) }}</span
            >
            <template v-else>
              <span v-if="ownDiscount(line) !== 0" class="block text-[11px] text-muted"
                >{{ ownLabel(line) }} −{{ money(ownDiscount(line)) }}</span
              >
              <span v-if="Number(line.voucher_discount ?? 0) !== 0" class="block text-[11px] text-muted"
                >{{ t('pos.voucher', { code: invoice.voucher?.code ?? '' }) }} −{{ money(line.voucher_discount ?? 0) }}</span
              >
            </template>
          </td>
          <td class="py-1 text-center">{{ qty(line.quantity) }}</td>
          <td class="py-1 text-end">{{ money(line.total) }}</td>
        </tr>
      </tbody>
    </table>

    <dl class="mt-2 grid grid-cols-[1fr_auto] gap-x-3 border-t border-dashed border-line-strong pt-2 text-xs">
      <template v-if="giftCovered !== 0">
        <dt>{{ t('offers.prepaid') }}</dt>
        <dd class="text-end">−{{ money(giftCovered) }}</dd>
      </template>
      <template v-if="voucherDiscount !== 0">
        <dt>{{ t('pos.voucher', { code: invoice.voucher?.code ?? '' }) }}</dt>
        <dd class="text-end">−{{ money(voucherDiscount) }}</dd>
      </template>
      <template v-if="discountOnly !== 0">
        <dt>{{ t('pos.discount') }}</dt>
        <dd class="text-end">−{{ money(discountOnly) }}</dd>
      </template>
      <template v-if="!invoice.is_receipt">
        <dt>{{ t('pos.total_excl_vat') }}</dt>
        <dd class="text-end">{{ money(invoice.net) }}</dd>
        <dt>{{ t('pos.vat_15') }}</dt>
        <dd class="text-end">{{ money(invoice.vat) }}</dd>
      </template>
      <dt class="text-sm font-bold">{{ invoice.is_receipt ? t('pos.total') : t('pos.total_incl_vat') }}</dt>
      <dd class="text-end text-sm font-bold">{{ money(invoice.total) }}</dd>
    </dl>

    <dl class="mt-2 grid grid-cols-[1fr_auto] gap-x-3 border-t border-dashed border-line-strong pt-2 text-xs">
      <template v-for="(p, i) in invoice.payments" :key="i">
        <dt>
          {{ t(`pos.methods.${p.method}`) }}<span v-if="p.reference" class="text-muted" dir="ltr"> · {{ p.reference }}</span>
        </dt>
        <dd class="text-end">{{ money(p.amount) }}</dd>
      </template>
      <template v-if="Number(invoice.change) > 0">
        <dt>{{ t('pos.change') }}</dt>
        <dd class="text-end">{{ money(invoice.change) }}</dd>
      </template>
    </dl>

    <p v-if="invoice.reason" class="mt-2 text-xs">{{ t('pos.refund_reason') }}: {{ invoice.reason }}</p>
    <div v-if="qrImage" class="mt-3 flex justify-center"><img :src="qrImage" alt="ZATCA QR" class="size-44" /></div>
    <p class="mt-2 text-center text-xs text-muted">{{ t('pos.thank_you') }}</p>
  </article>
</template>
