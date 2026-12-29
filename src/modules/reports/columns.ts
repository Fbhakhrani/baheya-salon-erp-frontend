import type { ReportName, SalesGroup } from './api'

/** A report column: an amount (the default), a count, a percent or text. */
export type Col = { key: string; kind?: 'money' | 'count' | 'text' | 'percent' }

/** The columns of each report; the sales report's first column follows how it is grouped. */
export function reportColumns(group: SalesGroup): Record<ReportName, Col[]> {
  const salesLabel: Col = ['branch', 'cashier'].includes(group) ? { key: group, kind: 'text' } : { key: 'period', kind: 'text' }
  return {
    sales: [
      salesLabel,
      { key: 'invoices', kind: 'count' },
      { key: 'credit_notes', kind: 'count' },
      { key: 'sales' },
      { key: 'refunds' },
      { key: 'discounts' },
      { key: 'prepaid_used' },
      { key: 'net' },
      { key: 'vat' },
      { key: 'total' },
      { key: 'cost' },
      { key: 'margin' },
      { key: 'prepaid' },
    ],
    payments: [{ key: 'method', kind: 'text' }, { key: 'payments', kind: 'count' }, { key: 'taken' }, { key: 'paid_back' }, { key: 'net' }],
    staff: [
      { key: 'name', kind: 'text' },
      { key: 'services', kind: 'count' },
      { key: 'service_sales' },
      { key: 'product_sales' },
      { key: 'net' },
      { key: 'commission' },
    ],
    commission: [
      { key: 'issued_at', kind: 'text' },
      { key: 'code', kind: 'text' },
      { key: 'staff', kind: 'text' },
      { key: 'service', kind: 'text' },
      { key: 'quantity', kind: 'count' },
      { key: 'net' },
      { key: 'rate', kind: 'text' },
      { key: 'rate_source', kind: 'text' },
      { key: 'commission' },
    ],
    items: [
      { key: 'name', kind: 'text' },
      { key: 'kind', kind: 'text' },
      { key: 'quantity', kind: 'count' },
      { key: 'discount' },
      { key: 'net' },
      { key: 'cost' },
      { key: 'margin' },
      { key: 'margin_percent', kind: 'percent' },
    ],
    clients: [
      { key: 'client', kind: 'text' },
      { key: 'mobile', kind: 'text' },
      { key: 'visits', kind: 'count' },
      { key: 'sales' },
      { key: 'refunds' },
      { key: 'net' },
      { key: 'total' },
      { key: 'last_visit', kind: 'text' },
    ],
    invoices: [
      { key: 'issued_at', kind: 'text' },
      { key: 'code', kind: 'text' },
      { key: 'type', kind: 'text' },
      { key: 'branch', kind: 'text' },
      { key: 'client', kind: 'text' },
      { key: 'cashier', kind: 'text' },
      { key: 'methods', kind: 'text' },
      { key: 'discount' },
      { key: 'net' },
      { key: 'vat' },
      { key: 'total' },
    ],
    vat: [
      { key: 'vat_rate', kind: 'text' },
      { key: 'sales_net' },
      { key: 'sales_vat' },
      { key: 'refunds_net' },
      { key: 'refunds_vat' },
      { key: 'net' },
      { key: 'vat' },
    ],
  }
}
