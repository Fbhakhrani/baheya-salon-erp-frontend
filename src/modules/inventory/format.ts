import type { StockUnit } from '@/types/api'

type Translate = (key: string) => string

/** A stock unit's short name in the current language: "pcs", "قطعة". */
export function unitName(unit: string | null | undefined, t: Translate): string {
  return unit ? t(`inventory.units.${unit}`) : ''
}

/** "600 g", "1,250.5 ml", "12 pcs" — trailing zeros dropped. */
export function quantity(value: string | number | null | undefined, unit: StockUnit, t: Translate): string {
  const number = Number(value ?? 0)
  return `${number.toLocaleString('en', { maximumFractionDigits: 3 })} ${unitName(unit, t)}`
}
