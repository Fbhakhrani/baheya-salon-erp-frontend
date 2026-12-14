import type { StockUnit } from '@/types/api'

type Translate = (key: string) => string

/** "600 g", "1,250.5 ml", "12 pcs" — trailing zeros dropped. */
export function quantity(value: string | number | null | undefined, unit: StockUnit, t: Translate): string {
  const number = Number(value ?? 0)
  return `${number.toLocaleString('en', { maximumFractionDigits: 3 })} ${t(`inventory.units.${unit}`)}`
}
