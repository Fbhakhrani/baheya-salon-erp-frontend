import { describe, expect, it } from 'vitest'
import { readStatement, statementAmount, statementDate } from '@/modules/accounting/statementCsv'

describe('bank statement CSV', () => {
  it('reads dates day first and checks they exist', () => {
    expect(statementDate('2027-03-05')).toBe('2027-03-05')
    expect(statementDate('05/03/2027')).toBe('2027-03-05')
    expect(statementDate('5-3-2027 10:15')).toBe('2027-03-05')
    expect(statementDate('31/02/2027')).toBeNull()
    expect(statementDate('Closing balance')).toBeNull()
  })

  it('reads amounts the way banks write them', () => {
    expect(statementAmount('1,250.50')).toBe('1250.50')
    expect(statementAmount('(25.00)')).toBe('-25.00')
    expect(statementAmount('25.00 DR')).toBe('-25.00')
    expect(statementAmount('SAR 10')).toBe('10.00')
    expect(statementAmount('')).toBeNull()
    expect(statementAmount('abc')).toBeNull()
  })

  it('takes one signed amount column after a title row', () => {
    const csv =
      'Al Rajhi Bank statement,,\nDate,Description,Amount\n07/03/2027,"Deposit, cash",12000\n08/03/2027,Rent,"-8,000.00"\n,Closing balance,\n'
    const read = readStatement(csv)
    expect(read.missing).toEqual([])
    expect(read.lines).toEqual([
      { date: '2027-03-07', description: 'Deposit, cash', reference: null, amount: '12000.00' },
      { date: '2027-03-08', description: 'Rent', reference: null, amount: '-8000.00' },
    ])
    expect(read.skipped).toEqual([])
  })

  it('takes separate money out and money in columns, in Arabic too', () => {
    const csv = '\uFEFFالتاريخ,البيان,المرجع,مدين,دائن\n2027-03-31,رسوم,R1,25,\n2027-03-31,فوائد,,,10\nbad,x,,5,\n2027-03-30,empty,,,\n'
    const read = readStatement(csv)
    expect(read.lines.map((l) => [l.amount, l.reference])).toEqual([
      ['-25.00', 'R1'],
      ['10.00', null],
    ])
    expect(read.skipped).toEqual([
      { row: 4, reason: 'date' },
      { row: 5, reason: 'amount' },
    ])
  })

  it('says which columns it could not find', () => {
    expect(readStatement('when,what\n1,2').missing).toEqual(['date', 'amount'])
  })
})
