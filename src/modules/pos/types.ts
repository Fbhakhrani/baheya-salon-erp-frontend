import type { PaymentMethod } from '@/types/api'

/** One way of paying in the payment dialog. */
export interface PaymentRow {
  method: PaymentMethod
  amount: number
  reference: string
  /** Gift card payments: the card's code. */
  giftCode?: string
}
