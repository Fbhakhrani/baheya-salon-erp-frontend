import { watchDebounced } from '@vueuse/core'
import { computed, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors, type ValidationErrors } from '@/app/http'
import { posApi, type CheckoutInput } from '@/modules/pos/api'
import type { useCart } from '@/modules/pos/cart'
import type { CartQuote } from '@/types/api'

/** A cart line's prices as the screen shows them. */
export interface LineRow {
  gross: number
  discount: number
  total: number
  label: string | null
  source: string | null
}

/**
 * The server's prices for the cart, with deals, memberships, packages and the voucher, asked for
 * as the cart changes. Until the quote for the cart as it is now comes back, the cart's own sums
 * are shown. A voucher is checked by a quote before it is kept on the cart.
 */
export function useCartQuote(cart: ReturnType<typeof useCart>, input: () => Omit<CheckoutInput, 'payments'>, branchId: Ref<string | null>) {
  const { t } = useI18n()

  const quote = ref<CartQuote | null>(null)
  const quoteKey = ref('')
  const quoteError = ref('')
  let quoteAbort: AbortController | null = null

  const voucherInput = ref('')
  const voucherError = ref('')
  const voucherChecking = ref(false)

  const firstError = (invalid: ValidationErrors) => Object.values(invalid.errors ?? {})[0]?.[0] ?? invalid.message

  const cartKey = computed(() => JSON.stringify([input(), cart.state.lines.length]))
  watchDebounced(
    cartKey,
    async (key) => {
      quoteAbort?.abort()
      if (!cart.state.lines.length || !branchId.value) {
        quote.value = null
        quoteError.value = ''
        return
      }
      quoteAbort = new AbortController()
      try {
        quote.value = await posApi.quote(input(), quoteAbort.signal)
        quoteKey.value = key
        quoteError.value = ''
      } catch (e) {
        if ((e as { code?: string }).code === 'ERR_CANCELED') return
        const invalid = validationErrors(e)
        // A voucher kept on a cart (e.g. a held sale) that no longer applies: drop it, say why,
        // and price the cart again without it so its offers show.
        const refused = invalid?.errors?.voucher_code?.[0]
        if (refused && cart.state.voucher) {
          cart.state.voucher = null
          voucherError.value = refused
          quoteError.value = ''
          return
        }
        quoteError.value = invalid ? firstError(invalid) : ''
      }
    },
    { debounce: 250 },
  )

  /** The quote, only while it is for the cart as it is now. */
  const quoted = computed(() => (quote.value && quoteKey.value === cartKey.value ? quote.value : null))

  /** A cart line's prices: from the quote (a bundle adds up its services), else worked out here. */
  function lineRow(key: number): LineRow | undefined {
    const index = cart.state.lines.findIndex((l) => l.key === key)
    if (quoted.value) {
      const rows = quoted.value.lines.filter((r) => r.input === index)
      if (rows.length) {
        const sum = (k: 'gross' | 'discount' | 'total') => rows.reduce((s, r) => s + Number(r[k]), 0)
        const offer = rows.find((r) => r.discount_source && r.discount_source !== 'manual')
        return {
          gross: sum('gross'),
          discount: sum('discount'),
          total: sum('total'),
          label: offer?.discount_label ?? null,
          source: offer?.discount_source ?? null,
        }
      }
    }
    const local = cart.priced.value.find((r) => r.line.key === key)
    return local ? { gross: local.gross, discount: local.discount, total: local.total, label: null, source: null } : undefined
  }

  /** A line on a deal, membership, bundle, package or voucher takes no other discount. */
  const onOffer = (key: number): boolean => ['deal', 'membership', 'bundle', 'package', 'voucher'].includes(lineRow(key)?.source ?? '')

  const totals = computed(() => {
    const q = quoted.value
    if (!q) return { ...cart.totals.value, offers: 0, voucher: 0 }
    return {
      covered: Number(q.covered),
      coveredByPackages: Number(q.covered_by_packages ?? 0),
      offers: Number(q.offers),
      voucher: Number(q.voucher ?? 0),
      discount: Number(q.discount),
      net: Number(q.net),
      vat: Number(q.vat),
      total: Number(q.total),
    }
  })

  async function applyVoucher(): Promise<void> {
    const code = voucherInput.value.trim().toUpperCase()
    if (!code || !branchId.value || !cart.state.lines.length) return
    voucherChecking.value = true
    voucherError.value = ''
    try {
      await posApi.quote({ ...input(), voucher_code: code })
      cart.state.voucher = code
      voucherInput.value = ''
    } catch (e) {
      const invalid = validationErrors(e)
      voucherError.value = invalid
        ? (invalid.errors.voucher_code?.[0] ?? Object.values(invalid.errors)[0]?.[0] ?? invalid.message)
        : errorMessage(e, t('common.something_wrong'))
    } finally {
      voucherChecking.value = false
    }
  }

  function removeVoucher(): void {
    cart.state.voucher = null
    voucherError.value = ''
  }

  return {
    quoted,
    quoteError,
    lineRow,
    onOffer,
    totals,
    voucher: { input: voucherInput, error: voucherError, checking: voucherChecking, apply: applyVoucher, remove: removeVoucher },
  }
}
