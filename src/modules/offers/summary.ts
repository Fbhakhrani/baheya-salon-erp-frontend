import type { Deal, Voucher } from '@/types/api'

type T = (key: string, values?: Record<string, unknown>) => string

/** "20% off nails", "2 services for SAR 150.00", "Buy 2, get 1 free". */
export function dealSummary(deal: Deal, t: T, money: (v: number | string) => string): string {
  if (deal.kind === 'discount') {
    const amount = deal.discount_type === 'percent' ? `${Number(deal.value)}%` : money(deal.value ?? 0)
    return t('offers.summary.discount', { amount, on: t(`offers.applies.${deal.applies_to}`) })
  }
  if (deal.kind === 'combo')
    return t('offers.summary.combo', { n: (deal.items ?? []).reduce((s, i) => s + i.quantity, 0), price: money(deal.price ?? 0) })
  const free = Number(deal.get_percent) === 100
  return free
    ? t('offers.summary.buy_get_free', { buy: deal.buy_quantity, get: deal.get_quantity })
    : t('offers.summary.buy_get', { buy: deal.buy_quantity, get: deal.get_quantity, percent: Number(deal.get_percent) })
}

/** "20% off everything (up to SAR 30.00), from SAR 100.00". */
export function voucherSummary(voucher: Voucher, t: T, money: (v: number | string) => string): string {
  const amount = voucher.discount_type === 'percent' ? `${Number(voucher.value)}%` : money(voucher.value)
  let text = t('offers.summary.discount', { amount, on: t(`offers.applies.${voucher.applies_to}`) })
  if (voucher.max_discount) text += ` · ${t('offers.voucher_summary.up_to', { amount: money(voucher.max_discount) })}`
  if (voucher.min_spend) text += ` · ${t('offers.voucher_summary.min', { amount: money(voucher.min_spend) })}`
  return text
}
