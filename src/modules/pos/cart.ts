import { computed, reactive } from 'vue'
import { beforeVat, halalas, percentOf, sar, share, times, total } from '@/app/money'

/**
 * The POS cart. Totals here are for the screen; the server works out the invoice the same way
 * (line discount, then the cart discount spread over taxable lines, then VAT inside the price).
 */
export interface GiftSpec {
  type: 'value' | 'services'
  amount?: number
  services?: { service_id: string; quantity: number; name_en: string; name_ar: string | null }[]
  recipient_name?: string | null
  recipient_mobile?: string | null
  message?: string | null
  expires_on?: string | null
}

export interface CartBooking {
  date: string
  time: string
  startsAt: string
  endsAt: string
  /** A manager booked it although its department had no seat left: why. */
  overCapacity?: string
}

/** The reasons given for booking over capacity in a cart, sent with the hold, the sale or the reservation. */
export function overCapacityHeader(lines: { booking?: CartBooking | null }[]): Record<string, string> {
  const reasons = [...new Set(lines.map((l) => l.booking?.overCapacity?.trim()).filter((r): r is string => !!r))]
  return reasons.length ? { 'X-Over-Capacity': encodeURIComponent(reasons.join(' / ').slice(0, 255)) } : {}
}

export interface CartLine {
  key: number
  kind: 'service' | 'product' | 'wallet_topup' | 'gift_card' | 'package' | 'bundle'
  /** Packages: the package on sale (sessions, membership or bundle). */
  packageId?: string
  /** Service paid by the client's own package. */
  clientPackageItemId?: string
  packageName?: string
  name_en: string
  name_ar: string | null
  unitPrice: number
  quantity: number
  /** An amount (SAR) or a percent of the line, as discountMode says. */
  discount: number
  discountMode?: 'amount' | 'percent'
  staffId: string | null
  /** For services: who can do it (empty = anyone). */
  staffIds: string[]
  serviceId?: string
  productId?: string
  appointmentLineId?: string
  /** A service booked at the POS for a day and time (the staff member is staffId). */
  booking?: CartBooking
  /** The client asked for this staff member. */
  staffRequested?: boolean
  /** Shown with booked services: "16:00 · BK-000012". */
  note?: string
  onHand?: number
  /** Service paid by a gift of services: that gift card item, and its card's code. */
  giftCardItemId?: string
  giftCode?: string
  /** Booked services: what was booked, to price the line again when a gift card is taken off. */
  bookedServiceId?: string
  bookedPrice?: number
  /** A gift card being sold. */
  gift?: GiftSpec
  /** A booked time that could not be held again after the sale was left: choose another. */
  holdLost?: boolean
  /** Part of a bundle: its sessions and products are lines of their own, sold together. */
  bundleId?: string
  /** This sale of the bundle (the same bundle can be sold twice in one cart). */
  bundleKey?: string
  bundleName?: { name_en: string; name_ar: string | null }
}

export interface CartState {
  lines: CartLine[]
  /** An amount (SAR) or a percent of the cart, as discountMode says. */
  discount: number
  discountMode: 'amount' | 'percent'
  /** A discount voucher's code, once checked. */
  voucher: string | null
}

let nextKey = 1

export function useCart(vatRate: () => number) {
  const state = reactive<CartState>({ lines: [], discount: 0, discountMode: 'amount', voucher: null })

  function add(line: Omit<CartLine, 'key' | 'discount' | 'quantity'> & { quantity?: number }): void {
    // The same product again adds to its quantity.
    const same = line.productId && !line.bundleKey ? state.lines.find((l) => l.productId === line.productId && !l.bundleKey) : null
    if (same) {
      same.quantity += line.quantity ?? 1
      return
    }
    state.lines.push({ ...line, key: nextKey++, quantity: line.quantity ?? 1, discount: 0 })
  }

  /** Puts back a cart saved earlier (an unfinished sale). */
  function restore(saved: CartState): void {
    state.lines = saved.lines ?? []
    state.discount = saved.discount ?? 0
    state.discountMode = saved.discountMode ?? 'amount'
    state.voucher = saved.voucher ?? null
    nextKey = Math.max(nextKey, ...state.lines.map((l) => l.key + 1))
  }

  /** A bundle's line takes the whole bundle with it: it is sold whole. */
  function remove(key: number): void {
    const bundle = state.lines.find((l) => l.key === key)?.bundleKey
    state.lines = state.lines.filter((l) => l.key !== key && (!bundle || l.bundleKey !== bundle))
  }

  function clear(): void {
    state.lines = []
    state.discount = 0
    state.discountMode = 'amount'
    state.voucher = null
  }

  /**
   * The cart priced on the screen until the server's quote comes back: line and cart discounts,
   * gift cards and packages covering services, and the VAT inside each total. Worked in halalas.
   */
  const priced = computed(() => {
    const rows = state.lines.map((l) => {
      const gross = times(halalas(l.unitPrice), l.quantity)
      const capped = Math.min(l.discount || 0, 100)
      const manual = l.discountMode === 'percent' ? percentOf(gross, capped) : halalas(l.discount)
      // A service paid by a gift card or a package is fully covered; an amount gift card carries no VAT when sold.
      const discount = l.giftCardItemId || l.clientPackageItemId ? gross : Math.min(manual, gross)
      const taxable = l.kind === 'gift_card' ? l.gift?.type === 'services' : l.kind !== 'wallet_topup'
      return { line: l, gross, discount, taxable }
    })
    const taxable = rows.filter((r) => r.taxable && r.gross > r.discount)
    const base = taxable.reduce((s, r) => s + r.gross - r.discount, 0)
    const cartDiscount = state.discountMode === 'percent' ? percentOf(base, Math.min(state.discount || 0, 100)) : halalas(state.discount)
    let left = Math.min(cartDiscount, base)
    taxable.forEach((r, i) => {
      const remaining = r.gross - r.discount
      const part = i === taxable.length - 1 ? left : Math.min(remaining, share(cartDiscount, remaining, base || 1))
      r.discount += part
      left -= part
    })
    return rows.map((r) => {
      const total = r.gross - r.discount
      const covered = r.line.giftCardItemId || r.line.clientPackageItemId ? r.gross : 0
      const byPackage = r.line.clientPackageItemId ? r.gross : 0
      const net = beforeVat(total, r.taxable ? vatRate() : 0)
      return {
        ...r,
        gross: sar(r.gross),
        discount: sar(r.discount),
        total: sar(total),
        net: sar(net),
        vat: sar(total - net),
        covered: sar(covered),
        coveredByPackage: sar(byPackage),
      }
    })
  })

  const totals = computed(() => {
    const sum = (key: 'gross' | 'discount' | 'total' | 'net' | 'vat' | 'covered' | 'coveredByPackage') =>
      total(priced.value.map((r) => r[key]))
    const covered = sum('covered')
    return {
      gross: sar(sum('gross')),
      discount: sar(sum('discount') - covered),
      covered: sar(covered),
      coveredByPackages: sar(sum('coveredByPackage')),
      net: sar(sum('net')),
      vat: sar(sum('vat')),
      total: sar(sum('total')),
    }
  })

  return { state, add, remove, clear, restore, priced, totals }
}
