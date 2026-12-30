import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import type { Account, AccountType } from './api'

/** Small helpers shared by the accounting screens. */
export function useBooks() {
  const { locale, t } = useI18n()

  const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''

  /** 1234.5 -> 1,234.50; zero shows as a dash in statements when asked. */
  const amount = (value: string | number | null | undefined, dashZero = false): string => {
    const n = Number(value ?? 0)
    if (dashZero && Math.abs(n) < 0.005) return '—'
    const text = Math.abs(n).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return n < 0 ? `(${text})` : text
  }

  /** An amount with its currency code after it when it is not in SAR, the currency of the books. */
  const inCurrency = (value: string | number | null | undefined, currency?: string | null, dashZero = false): string => {
    const text = amount(value, dashZero)
    return currency && currency !== 'SAR' && text !== '—' ? `${text} ${currency}` : text
  }

  /** An asset's useful life: "3 years", "1 year", "18 months". */
  const life = (months: number): string =>
    months % 12 === 0 ? t('assets.years', { n: months / 12 }, months / 12) : t('assets.months', { n: months }, months)

  return { local, amount, inCurrency, life }
}

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => iso(new Date())
export const monthStart = () => {
  const d = new Date()
  return iso(new Date(d.getFullYear(), d.getMonth(), 1))
}

/** Where an automatic entry came from, when the app has a page for it. */
export function sourceRoute(type: string | null, id: string | null): RouteLocationRaw | null {
  if (!type || !id) return null
  switch (type) {
    case 'invoice':
      return { name: 'invoice', params: { id } }
    case 'shift':
      return { name: 'shift', params: { id } }
    case 'stock_document':
      return { name: 'inventory.operations.show', params: { id } }
    case 'payroll_run':
    case 'payroll_payment':
      return { name: 'people.payroll.run', params: { id } }
    case 'loan':
    case 'loan_repayment':
      return { name: 'people.loans' }
    case 'bill':
      return { name: 'accounting.bill', params: { id } }
    case 'supplier_payment':
      return { name: 'purchasing.payment', params: { id } }
    case 'landed_cost':
      return { name: 'purchasing.landed.show', params: { id } }
    case 'money_transfer':
      return { name: 'accounting.transfers' }
    case 'fx_revaluation':
    case 'fx_revaluation_reversal':
      return { name: 'accounting.currencies' }
    default:
      return null
  }
}

/** Accounts that take entries, grouped by type, for pickers. */
export function postable(accounts: Account[], types?: AccountType[]): Account[] {
  return accounts.filter((a) => !a.is_group && a.is_active && (!types || types.includes(a.type)))
}

/** Laravel's validation errors as field => first message, or null for any other error. */
export function fieldErrors(
  error: unknown,
  validationErrors: (e: unknown) => { errors: Record<string, string[]> } | null,
): Record<string, string> | null {
  const invalid = validationErrors(error)
  return invalid ? Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? ''])) : null
}
