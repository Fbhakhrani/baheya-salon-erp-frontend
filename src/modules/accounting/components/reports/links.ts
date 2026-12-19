import type { RouteLocationRaw } from 'vue-router'

/** The ledger of an account over a period, from a line of a report. */
export function ledgerLink(accountId: string | undefined, from: string, to: string): RouteLocationRaw | null {
  return accountId ? { name: 'accounting.reports', query: { report: 'ledger', account_id: accountId, from, to } } : null
}
