import type { Deal } from '@/types/api'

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
