import { parseCsv } from '@/app/csv'

/** A bank statement line read from the bank's CSV export. */
export interface StatementLine {
  date: string
  description: string | null
  reference: string | null
  amount: string
}

export interface StatementRead {
  lines: StatementLine[]
  /** Row numbers (as the spreadsheet counts them) that could not be read, with why. */
  skipped: { row: number; reason: 'date' | 'amount' }[]
  /** No column for the date or the amount was found in the header. */
  missing: ('date' | 'amount')[]
}

/** Header names banks use, in English and Arabic, for each column we need. */
const HEADERS: Record<'date' | 'description' | 'reference' | 'amount' | 'debit' | 'credit', string[]> = {
  date: ['date', 'transaction date', 'value date', 'posting date', 'التاريخ', 'تاريخ العملية', 'تاريخ القيد'],
  description: ['description', 'details', 'narration', 'narrative', 'particulars', 'الوصف', 'البيان', 'التفاصيل'],
  reference: ['reference', 'ref', 'ref no', 'reference number', 'cheque no', 'المرجع', 'رقم المرجع', 'رقم الشيك'],
  amount: ['amount', 'المبلغ'],
  debit: ['debit', 'withdrawal', 'withdrawals', 'money out', 'paid out', 'مدين', 'سحب', 'مسحوبات'],
  credit: ['credit', 'deposit', 'deposits', 'money in', 'paid in', 'دائن', 'إيداع', 'ايداع', 'إيداعات'],
}

const normal = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[._#:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** A date written 2027-03-05, 05/03/2027 or 05-03-2027 (day first, as Saudi banks write it). */
export function statementDate(raw: string): string | null {
  const s = raw.trim()
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)
  if (m) return valid(m[1]!, m[2]!, m[3]!)
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s)
  return m ? valid(m[3]!, m[2]!, m[1]!) : null
}

function valid(y: string, mo: string, d: string): string | null {
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso
}

/** An amount as banks write it: 1,250.50, (250.00) or -250, SAR 10, 25.00 DR. Empty is null. */
export function statementAmount(raw: string): string | null {
  let s = raw.trim().replace(/[\s,]|SAR|ر\.?س/gi, '')
  if (s === '') return null
  let sign = 1
  if (/^\(.*\)$/.test(s)) {
    sign = -1
    s = s.slice(1, -1)
  }
  if (/DR$/i.test(s)) {
    sign = -sign
    s = s.slice(0, -2)
  } else if (/CR$/i.test(s)) s = s.slice(0, -2)
  if (!/^[-+]?\d+(\.\d+)?$/.test(s)) return null
  const value = Number(s) * sign
  return Number.isFinite(value) ? value.toFixed(2) : null
}

/**
 * Reads a bank's CSV export: finds the header row, then the date, description, reference and
 * either one signed amount column or separate money-out and money-in columns.
 */
export function readStatement(text: string): StatementRead {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''), 5000)
  const find = (row: string[], key: keyof typeof HEADERS) => row.findIndex((c) => HEADERS[key].includes(normal(c)))
  const headerAt = rows.findIndex(
    (r) => find(r, 'date') >= 0 && (find(r, 'amount') >= 0 || find(r, 'debit') >= 0 || find(r, 'credit') >= 0),
  )
  if (headerAt < 0) {
    const any = rows.slice(0, 20)
    return {
      lines: [],
      skipped: [],
      missing: [
        ...(any.some((r) => find(r, 'date') >= 0) ? [] : (['date'] as const)),
        ...(any.some((r) => find(r, 'amount') >= 0 || find(r, 'debit') >= 0 || find(r, 'credit') >= 0) ? [] : (['amount'] as const)),
      ],
    }
  }
  const header = rows[headerAt]!
  const col = Object.fromEntries((Object.keys(HEADERS) as (keyof typeof HEADERS)[]).map((k) => [k, find(header, k)])) as Record<
    keyof typeof HEADERS,
    number
  >
  const cell = (row: string[], i: number) => (i >= 0 ? (row[i] ?? '').trim() : '')

  const lines: StatementLine[] = []
  const skipped: StatementRead['skipped'] = []
  rows.slice(headerAt + 1).forEach((row, i) => {
    if (row.every((c) => c.trim() === '')) return
    const number = headerAt + i + 2
    const date = statementDate(cell(row, col.date))
    let amount: string | null
    if (col.amount >= 0) amount = statementAmount(cell(row, col.amount))
    else {
      const out = statementAmount(cell(row, col.debit)) ?? '0.00'
      const inn = statementAmount(cell(row, col.credit)) ?? '0.00'
      amount = (Math.round((Math.abs(Number(inn)) - Math.abs(Number(out))) * 100) / 100).toFixed(2)
    }
    // A closing-balance or totals row has no date: skip it quietly only when it also has no amount.
    if (!date) {
      if (amount !== null && Number(amount) !== 0) skipped.push({ row: number, reason: 'date' })
      return
    }
    if (amount === null || Number(amount) === 0) {
      skipped.push({ row: number, reason: 'amount' })
      return
    }
    lines.push({ date, description: cell(row, col.description) || null, reference: cell(row, col.reference) || null, amount })
  })
  return { lines, skipped, missing: [] }
}
