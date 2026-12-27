import { http } from '@/app/http'
import { ref, watch } from 'vue'

/** A currency and how many SAR one unit of it is worth. */
export interface Currency {
  code: string
  name_en: string
  name_ar: string
  symbol: string | null
  decimals: number
  rate: string
  is_base: boolean
  is_active: boolean
  rate_changed_at?: string | null
  rate_changed_by?: string | null
}

export const BASE = 'SAR'

const list = ref<Currency[]>([])
let loading: Promise<Currency[]> | null = null

/** The currencies (loaded once a session; `reload` after changing them). */
export function useCurrencies() {
  const load = (force = false): Promise<Currency[]> => {
    if (!force && (list.value.length || loading)) return loading ?? Promise.resolve(list.value)
    loading = http
      .get<{ data: Currency[] }>('/currencies')
      .then((r) => (list.value = r.data.data))
      .catch(() => list.value)
      .finally(() => (loading = null))
    return loading
  }
  void load()
  const rateOf = (code: string) => (code === BASE ? '1' : (list.value.find((c) => c.code === code)?.rate ?? '1'))
  return { currencies: list, load, rateOf }
}

/**
 * An amount in a currency, in SAR at a rate, rounded to halalas half away from zero, as the books
 * round it. 135.70 × 3.75 is 508.875 exactly; in floating point it is 508.87499…, so the
 * halalas are taken to 12 significant digits before rounding.
 */
export const toBase = (amount: number | string, rate: number | string | null | undefined): number => {
  const halalas = Number((Number(amount) * Number(rate || 1) * 100).toPrecision(12))
  return (Math.sign(halalas) * Math.round(Math.abs(halalas))) / 100
}

/**
 * A SAR amount in a document's currency, as the starting price of a line (a product's cost is
 * kept in SAR): "" when there is nothing to start from.
 */
export function fromBase(amountSar: number | string | null | undefined, currency: string, rate: number | string): string {
  const amount = Number(amountSar ?? 0)
  if (!amount) return ''
  const perUnit = currency === BASE ? 1 : Number(rate) || 1
  return (amount / perUnit).toFixed(2)
}

/**
 * Keeps the prices typed on a document's lines worth the same when its currency changes (a
 * product added before the supplier, whose usual currency is dollars, keeps its price, now in
 * dollars). `when` leaves alone a currency set by loading a document or an order.
 */
export function usePricesFollowCurrency(
  currency: () => string,
  lines: () => { unitCost: string }[],
  when: () => boolean = () => true,
): void {
  const { rateOf } = useCurrencies()
  watch(currency, (to, from) => {
    if (!from || to === from || !when()) return
    const factor = Number(rateOf(from)) / Number(rateOf(to) || 1)
    for (const line of lines()) {
      if (line.unitCost !== '' && Number(line.unitCost)) line.unitCost = String(Number((Number(line.unitCost) * factor).toFixed(4)))
    }
  })
}
