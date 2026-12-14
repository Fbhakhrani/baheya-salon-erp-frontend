import type { CommissionRate } from '@/types/api'

/** "10%" or "SAR 150.00". */
export function formatCommission(rate: Pick<CommissionRate, 'type' | 'value'>, money: (value: string) => string): string {
  return rate.type === 'percent' ? `${Number(rate.value).toLocaleString('en', { maximumFractionDigits: 2 })}%` : money(rate.value)
}
