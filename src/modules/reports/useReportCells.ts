import type { Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import type { Report, ReportName, SalesGroup } from './api'
import type { Col } from './columns'

/** How a report's cells and totals are written: amounts without the currency, dates, names, methods. */
export function useReportCells(tab: Ref<ReportName>, filters: { group: SalesGroup }, report: Ref<Report | null>) {
  const { t, locale } = useI18n()
  const format = useFormat()

  /** Amounts without the currency, so wide reports fit; the page says they are in SAR. */
  const amount = (v: number): string =>
    new Intl.NumberFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn' : 'en-SA', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(v)
  const local = (en: unknown, ar: unknown): string => {
    const value = (locale.value === 'ar' && ar) || en
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
  }
  const month = (day: string) =>
    new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' }).format(
      new Date(`${day}T12:00:00`),
    )

  function cell(row: Record<string, string | number | null>, col: Col): string {
    switch (col.key) {
      case 'name':
        return local(row.name_en, row.name_ar)
      case 'period': {
        const day = String(row.day)
        if (filters.group === 'month') return month(day)
        if (filters.group === 'week') return t('reports.week_of', { date: format.date(day) })
        return format.date(day)
      }
      case 'branch':
        return local(row.name_en ?? row.branch_en, row.name_ar ?? row.branch_ar)
      case 'cashier':
        return String((tab.value === 'sales' ? row.name_en : row.cashier) || t('reports.unknown_cashier'))
      case 'method':
        return t(`pos.methods.${row.method}`)
      case 'methods':
        return String(row.methods || '')
          .split(',')
          .filter(Boolean)
          .map((m) => t(`pos.methods.${m}`))
          .join(', ')
      case 'kind':
        return t(`reports.kinds.${row.kind}`)
      case 'type':
        return t(`reports.types.${row.type}`)
      case 'day':
      case 'last_visit':
        return row[col.key] ? format.date(String(row[col.key])) : '—'
      case 'issued_at':
      case 'code':
        return String(row[col.key] ?? '')
      case 'staff':
        return local(row.staff_en, row.staff_ar)
      case 'service':
        return local(row.name_en, row.name_ar)
      case 'client':
        return tab.value === 'clients' ? local(row.name_en, row.name_ar) : String(row.client || '—')
      case 'mobile':
        return format.phone(row.mobile ? String(row.mobile) : null)
      case 'rate':
        if (!row.rate_type) return '—'
        return row.rate_type === 'percent' ? `${Number(row.rate_value)}%` : amount(Number(row.rate_value))
      case 'rate_source':
        return t(`reports.sources.${row.rate_source ?? 'none'}`)
      case 'vat_rate':
        return `${Number(row.vat_rate)}%`
    }
    const v = row[col.key]
    if (v === null || v === undefined) return '—'
    if (col.kind === 'percent') return `${v}%`
    if (col.kind === 'count') return format.number(v)
    return amount(Number(v))
  }
  function total(col: Col, i: number): string {
    if (i === 0) return t('reports.total')
    if (tab.value === 'invoices' && col.key === 'code') return format.number(report.value?.totals.invoices)
    const v = report.value?.totals[col.key]
    if (v === undefined || col.kind === 'text') return ''
    return col.kind === 'count' ? format.number(v) : amount(Number(v))
  }

  return { amount, cell, total }
}
