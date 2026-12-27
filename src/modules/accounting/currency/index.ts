import { http } from '@/app/http'
import { ref } from 'vue'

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

/** An amount in a currency, in SAR at a rate, rounded to halalas. */
export const toBase = (amount: number | string, rate: number | string) => Math.round(Number(amount) * Number(rate || 1) * 100) / 100
