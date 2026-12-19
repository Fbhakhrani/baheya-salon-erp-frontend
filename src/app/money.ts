/**
 * Exact money on the screen. Amounts are worked in whole halalas (integers), so adding, VAT and
 * shares never pick up the float errors of 0.1 + 0.2, and round half away from zero as the
 * server does. Amounts come in as the server's strings ("1234.50") or typed text, and go back
 * out as SAR numbers or two-decimal text.
 */

/** Rounds a / b to a whole number, half away from zero (b > 0). */
function divide(a: number, b: number): number {
  const q = Math.floor((Math.abs(a) * 2 + b) / (2 * b))
  return a < 0 ? -q : q
}

/** A decimal as a whole number of `places` decimal places, e.g. scaled('12.345', 3) = 12345. */
function scaled(value: number | string | null | undefined, places: number): number {
  if (value === null || value === undefined || value === '') return 0
  const text = typeof value === 'number' ? value.toFixed(places + 2) : String(value).trim()
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text)
  if (!match) return 0
  const [, sign, whole = '', frac = ''] = match
  const digits = Number((whole || '0') + frac.padEnd(places + 1, '0').slice(0, places + 1))
  const n = divide(digits, 10)
  return sign === '-' ? -n : n
}

/** An amount in halalas: halalas('12.345') = 1235, halalas(0.1) = 10. Not a number gives 0. */
export const halalas = (value: number | string | null | undefined): number => scaled(value, 2)

/** Halalas back to SAR, as a number for the screen or a request. */
export const sar = (h: number): number => h / 100

/** Halalas as two-decimal text, for amount inputs: "12.50", "-0.05". */
export function text(h: number): string {
  const sign = h < 0 ? '-' : ''
  const a = Math.abs(h)
  return `${sign}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`
}

/** The sum of amounts, in halalas. */
export const total = (values: (number | string | null | undefined)[]): number => values.reduce<number>((s, v) => s + halalas(v), 0)

/** A percent of an amount, in halalas: percentOf(1000, 15) = 150 (rates up to three decimals). */
export const percentOf = (h: number, rate: number | string): number => divide(h * scaled(rate, 3), 100_000)

/** The part of an amount before VAT, in halalas: beforeVat(11500, 15) = 10000. */
export const beforeVat = (h: number, rate: number | string): number => divide(h * 100_000, 100_000 + scaled(rate, 3))

/** A share of an amount in proportion part / whole, in halalas (whole > 0). */
export const share = (h: number, part: number, whole: number): number => divide(h * part, whole)

/** An amount times a quantity (up to three decimals), in halalas: times(1250, '2.5') = 3125. */
export const times = (h: number, quantity: number | string): number => divide(h * scaled(quantity, 3), 1000)

/** Two decimals as text, straight from any amount: money2('7.005') = "7.01". */
export const money2 = (value: number | string | null | undefined): string => text(halalas(value))
