<script setup lang="ts">
import {
  CalendarCheck,
  CalendarClock,
  FileClock,
  Lock,
  Pencil,
  Crown,
  Gift,
  Layers,
  Minus,
  Package,
  Tag,
  Plus,
  Printer,
  Scissors,
  Search,
  ShoppingBag,
  TicketPercent,
  Trash2,
  Wallet,
  X,
} from 'lucide-vue-next'
import { useIntervalFn, watchDebounced } from '@vueuse/core'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { bookingsApi } from '@/modules/bookings/api'
import ClientPicker from '@/modules/bookings/components/ClientPicker.vue'
import { clock, dayTitle } from '@/modules/bookings/time'
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { posApi, type CheckoutInput } from '@/modules/pos/api'
import { useCart, type CartState, type GiftSpec } from '@/modules/pos/cart'
import ClientPackages from '@/modules/pos/components/ClientPackages.vue'
import GiftCardRedeemer from '@/modules/pos/components/GiftCardRedeemer.vue'
import GiftCardSeller from '@/modules/pos/components/GiftCardSeller.vue'
import InvoiceReceipt from '@/modules/pos/components/InvoiceReceipt.vue'
import CategoryFilter, { type FilterCategory } from '@/modules/pos/components/CategoryFilter.vue'
import DiscountInput from '@/modules/pos/components/DiscountInput.vue'
import PaymentDialog from '@/modules/pos/components/PaymentDialog.vue'
import ServiceBooking, { type BookingPick } from '@/modules/pos/components/ServiceBooking.vue'
import TillButton from '@/modules/pos/shifts/TillButton.vue'
import UnfinishedSales from '@/modules/pos/components/UnfinishedSales.vue'
import type { PaymentRow } from '@/modules/pos/types'
import { useSettings } from '@/modules/settings/store'
import type { Appointment, CartQuote, ClientPackage, GiftCard, Invoice, Package as PackageType, PosCatalog, PosClient } from '@/types/api'

/**
 * The till. One cart for the client's booked services, walk-in services, products and a
 * wallet top-up, paid in one go with one or several methods.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const settings = useSettings()
const toast = useToast()
const format = useFormat()
const { branches, branchId, branch, load: loadBranches, choose } = useBookingBranch()

const vatRate = ref(15)
const giftMonths = ref(12)
const cart = useCart(() => vatRate.value)
const catalog = ref<PosCatalog | null>(null)
const tab = ref<'services' | 'products' | 'visits' | 'wallet' | 'gift' | 'packages'>('services')

/** The catalogue tabs. */
const catalogTabs = computed(
  () =>
    [
      { key: 'services', icon: Scissors, label: t('pos.tabs.services') },
      { key: 'products', icon: ShoppingBag, label: t('pos.tabs.products') },
      { key: 'visits', icon: CalendarCheck, label: t('pos.tabs.visits'), count: clientInfo.value?.visits.length },
      { key: 'wallet', icon: Wallet, label: t('pos.tabs.wallet') },
      { key: 'packages', icon: Layers, label: t('pos.tabs.packages') },
      { key: 'gift', icon: Gift, label: t('pos.tabs.gift') },
    ] as const,
)
const giftCards = ref<GiftCard[]>([])
const term = ref('')
const category = ref<string | null>(null)

const client = ref<PickedClient | null>(null)
const newClient = ref<NewClient | null>(null)
const guestName = ref<string | null>(null)
const clientInfo = ref<PosClient | null>(null)
const topUp = ref<number | null>(null)
const notes = ref('')

const paying = ref(false)
const saving = ref(false)
const payError = ref('')
const issued = ref<Invoice | null>(null)

const canDiscount = computed(() => session.can('sales.discount'))
const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const timezone = computed(() => branch.value?.timezone ?? 'Asia/Riyadh')

onMounted(async () => {
  const [values] = await Promise.all([settings.load(), loadBranches()])
  vatRate.value = Number(values.vat_rate)
  bookingOrder.value = values.pos_booking_order ?? 'staff_first'
  giftMonths.value = Number(values.gift_card_months ?? 12)
  await loadCatalog()
  await resumeLast()
  if (typeof route.query.appointment === 'string') await addVisitById(route.query.appointment)
  if (route.query.unfinished) void openDrafts()
})

async function loadCatalog(): Promise<void> {
  if (branchId.value) catalog.value = await posApi.catalog(branchId.value)
}

watch(branchId, async (now, before) => {
  if (before && now !== before) {
    // The other branch's sale stays saved; this branch starts with its own last one.
    await saveDraft()
    resetSale()
    await loadCatalog()
    await resumeLast()
  }
})

// The client's visits waiting to be paid, and her wallet.
watch(client, async (c) => {
  clientInfo.value = c && branchId.value ? await posApi.client(c.id, branchId.value) : null
  if (clientInfo.value?.visits.length && !cart.state.lines.some((l) => l.appointmentLineId)) tab.value = 'visits'
})

// ---------- Catalogue ----------

const categories = computed(() => {
  const list = tab.value === 'products' ? (catalog.value?.products ?? []) : (catalog.value?.services ?? [])
  const seen = new Map<string, FilterCategory>()
  for (const item of list) {
    if (!item.category) continue
    const c = seen.get(item.category.id)
    if (c) c.count++
    else seen.set(item.category.id, { ...item.category, count: 1 })
  }
  return [...seen.values()]
})

const matches = (item: {
  name_en: string
  name_ar: string | null
  code: string
  category: { id: string; name_en: string; name_ar: string | null } | null
  barcode?: string | null
}) => {
  const q = term.value.trim().toLowerCase()
  const inCategory = !category.value || item.category?.id === category.value
  const found =
    !q ||
    `${item.name_en} ${item.name_ar ?? ''} ${item.code} ${item.barcode ?? ''} ${item.category?.name_en ?? ''} ${item.category?.name_ar ?? ''}`
      .toLowerCase()
      .includes(q)
  return inCategory && found
}
const services = computed(() => (catalog.value?.services ?? []).filter(matches))
const products = computed(() => (catalog.value?.products ?? []).filter(matches))

watch(tab, () => {
  category.value = null
  term.value = ''
})

// ---------- Booking services (as on the Macros POS) ----------

/** Appointment: a day, time and beautician; walk-in: the queue, the beautician optional. */
const bookingMode = ref<'appointment' | 'walk_in'>('appointment')
const bookingOrder = ref<'staff_first' | 'time_first'>('staff_first')
const chooseBeautician = ref(false)
const booking = ref<{ service: PosCatalog['services'][number]; lineKey: number | null; walkIn: boolean } | null>(null)
const bookingOpen = computed({
  get: () => booking.value !== null,
  set: (v: boolean) => {
    if (!v) booking.value = null
  },
})

/** Other bookings in the cart, so the same beautician is not booked twice. */
const takenTimes = computed(() =>
  cart.state.lines
    .filter((l) => l.booking && l.staffId && l.key !== booking.value?.lineKey)
    .map((l) => ({ staffId: l.staffId!, startsAt: l.booking!.startsAt, endsAt: l.booking!.endsAt })),
)
const editingLine = computed(() => cart.state.lines.find((l) => l.key === booking.value?.lineKey) ?? null)

function onBooked(pick: BookingPick): void {
  const service = booking.value?.service
  if (!service) return
  const line = editingLine.value
  if (line) {
    const before = { staffId: line.staffId, requested: line.staffRequested, booking: line.booking }
    line.staffId = pick.staffId
    line.staffRequested = pick.requested
    line.booking = pick.booking
    line.holdLost = false
    void holdTime(line.key, () => {
      line.staffId = before.staffId
      line.staffRequested = before.requested
      line.booking = before.booking
    })
    if (line.bundleKey) {
      const key = line.bundleKey
      booking.value = null
      setTimeout(() => nextBundleSession(key), 0)
    }
    return
  }
  cart.add({
    kind: 'service',
    name_en: service.name_en,
    name_ar: service.name_ar,
    unitPrice: Number(service.price),
    staffId: pick.staffId,
    staffIds: service.staff_ids,
    serviceId: service.id,
    staffRequested: pick.requested,
    booking: pick.booking,
  })
  const added = cart.state.lines[cart.state.lines.length - 1]
  if (added?.booking) void holdTime(added.key, () => cart.remove(added.key))
}

function editBooking(key: number, walkIn?: boolean): void {
  const line = cart.state.lines.find((l) => l.key === key)
  const service = catalog.value?.services.find((s) => s.id === line?.serviceId)
  if (line && service) booking.value = { service, lineKey: key, walkIn: walkIn ?? !line.booking }
}

const bookingLabel = (l: { booking?: { date: string; time: string }; staffId: string | null }) =>
  l.booking ? `${dayTitle(l.booking.date, locale.value)} · ${l.booking.time}${l.staffId ? ` · ${staffName(l.staffId)}` : ''}` : ''
const staffName = (id: string) => {
  const s = catalog.value?.staff.find((m) => m.id === id)
  return s ? local(s) : ''
}

function addService(s: PosCatalog['services'][number]): void {
  if (bookingMode.value === 'appointment' || chooseBeautician.value) {
    booking.value = { service: s, lineKey: null, walkIn: bookingMode.value === 'walk_in' }
    return
  }
  cart.add({
    kind: 'service',
    name_en: s.name_en,
    name_ar: s.name_ar,
    unitPrice: Number(s.price),
    staffId: null,
    staffIds: s.staff_ids,
    serviceId: s.id,
  })
}

function addProduct(p: PosCatalog['products'][number]): void {
  cart.add({
    kind: 'product',
    name_en: p.name_en,
    name_ar: p.name_ar,
    unitPrice: Number(p.price),
    staffId: null,
    staffIds: [],
    productId: p.id,
    onHand: Number(p.on_hand),
  })
}

/** Scanning a barcode into the search box adds the product at once. */
function onSearchEnter(): void {
  const code = term.value.trim()
  const product = catalog.value?.products.find((p) => p.barcode === code || p.code.toLowerCase() === code.toLowerCase())
  if (product) {
    addProduct(product)
    term.value = ''
  }
}

function addVisit(visit: Appointment): void {
  for (const line of visit.lines ?? []) {
    if (cart.state.lines.some((l) => l.appointmentLineId === line.id)) continue
    cart.add({
      kind: 'service',
      name_en: line.service.name_en,
      name_ar: line.service.name_ar,
      unitPrice: Number(line.price),
      staffId: line.staff?.id ?? null,
      staffIds: [],
      appointmentLineId: line.id,
      bookedServiceId: line.service.id,
      bookedPrice: Number(line.price),
      note: `${visit.status === 'waiting' ? t('bookings.queue_no', { number: visit.queue_number }) : clock(line.starts_at, timezone.value)} · ${visit.code}`,
    })
  }
}

async function addVisitById(id: string): Promise<void> {
  try {
    const visit = await bookingsApi.get(id)
    if (visit.invoice_id) {
      toast.info(t('pos.already_paid', { code: visit.code }))
      return
    }
    if (visit.branch_id !== branchId.value) choose(visit.branch_id)
    if (visit.client) client.value = visit.client
    else guestName.value = visit.guest_name ?? ''
    addVisit(visit)
  } finally {
    void router.replace({ query: {} })
  }
}

function addGift(spec: GiftSpec, price: number): void {
  const what = spec.type === 'value' ? format.money(price) : (spec.services ?? []).map((s) => `${local(s)} ×${s.quantity}`).join(', ')
  cart.add({
    kind: 'gift_card',
    name_en: 'Gift card',
    name_ar: 'بطاقة هدية',
    unitPrice: price,
    staffId: null,
    staffIds: [],
    gift: spec,
    note: [what, spec.recipient_name ? t('gift.for', { name: spec.recipient_name }) : ''].filter(Boolean).join(' · '),
  })
}

/** Sessions of each gift item already in the cart. */
const usedGiftItems = computed(() => {
  const used: Record<string, number> = {}
  for (const l of cart.state.lines) if (l.giftCardItemId) used[l.giftCardItemId] = (used[l.giftCardItemId] ?? 0) + 1
  return used
})

/** A session from a gift of services: it pays for a matching service in the cart, or adds one. */
function useGiftItem(card: GiftCard, item: NonNullable<GiftCard['items']>[number]): void {
  const target = cart.state.lines.find(
    (l) => l.kind === 'service' && !l.giftCardItemId && (l.serviceId === item.service_id || l.bookedServiceId === item.service_id),
  )
  if (target) {
    target.giftCardItemId = item.id
    target.giftCode = card.code
    target.unitPrice = Number(item.unit_price)
    return
  }
  const service = catalog.value?.services.find((s) => s.id === item.service_id)
  cart.add({
    kind: 'service',
    name_en: item.service?.name_en ?? service?.name_en ?? '',
    name_ar: item.service?.name_ar ?? service?.name_ar ?? null,
    unitPrice: Number(item.unit_price),
    staffId: null,
    staffIds: service?.staff_ids ?? [],
    serviceId: item.service_id,
    giftCardItemId: item.id,
    giftCode: card.code,
  })
}

function releaseGift(key: number): void {
  const line = cart.state.lines.find((l) => l.key === key)
  if (!line) return
  delete line.giftCardItemId
  delete line.giftCode
  const service = catalog.value?.services.find((s) => s.id === (line.serviceId ?? line.bookedServiceId))
  if (service && !line.appointmentLineId) line.unitPrice = Number(service.price)
  else if (line.bookedPrice !== undefined) line.unitPrice = line.bookedPrice
}

// ---------- Packages ----------

/**
 * A bundle goes into the cart as its own lines: each session of a service a line of its own (so
 * each can have its own beautician, and for a booking its own day and time), and its products.
 */
function addBundle(p: PackageType): void {
  const bundleKey = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const tag = { bundleId: p.id, bundleKey, bundleName: { name_en: p.name_en, name_ar: p.name_ar } }
  for (const item of p.items ?? []) {
    if (item.service_id) {
      const s = catalog.value?.services.find((c) => c.id === item.service_id)
      for (let n = 0; n < item.quantity; n++) {
        cart.add({
          kind: 'service',
          name_en: s?.name_en ?? item.name_en ?? '',
          name_ar: s?.name_ar ?? item.name_ar,
          unitPrice: Number(s?.price ?? item.price ?? 0),
          staffId: null,
          staffIds: s?.staff_ids ?? [],
          serviceId: item.service_id,
          ...tag,
        })
      }
    } else if (item.product_id) {
      const product = catalog.value?.products.find((c) => c.id === item.product_id)
      cart.add({
        kind: 'product',
        name_en: product?.name_en ?? item.name_en ?? '',
        name_ar: product?.name_ar ?? item.name_ar,
        unitPrice: Number(product?.price ?? item.price ?? 0),
        staffId: null,
        staffIds: [],
        productId: item.product_id,
        quantity: item.quantity,
        ...(product ? { onHand: Number(product.on_hand) } : {}),
        ...tag,
      })
    }
  }
  // Booking, or choosing beauticians: go through the sessions one by one.
  if (bookingMode.value === 'appointment' || chooseBeautician.value) nextBundleSession(bundleKey)
}

/** The next session of a bundle still without its time (or beautician): choose it. */
function nextBundleSession(bundleKey: string): void {
  const appointment = bookingMode.value === 'appointment'
  const next = cart.state.lines.find(
    (l) => l.bundleKey === bundleKey && l.kind === 'service' && !l.appointmentLineId && (appointment ? !l.booking : !l.staffId),
  )
  if (next) editBooking(next.key, !appointment)
}

function addPackage(p: PackageType): void {
  if (p.kind === 'bundle') {
    addBundle(p)
    return
  }
  const items = (p.items ?? []).map((i) => `${local({ name_en: i.name_en ?? '', name_ar: i.name_ar })} ×${i.quantity}`).join(', ')
  cart.add({
    kind: 'package',
    name_en: p.name_en,
    name_ar: p.name_ar,
    unitPrice: Number(p.price),
    staffId: null,
    staffIds: [],
    packageId: p.id,
    note: [
      items,
      p.discount_percent
        ? t('offers.member_discount', { percent: Number(p.discount_percent), on: t(`offers.applies.${p.discount_applies ?? 'all'}`) })
        : '',
    ]
      .filter(Boolean)
      .join(' · '),
  })
}

const packageGroups = computed(() =>
  (['bundle', 'sessions', 'membership'] as const)
    .map((kind) => ({ kind, packages: (catalog.value?.packages ?? []).filter((p) => p.kind === kind) }))
    .filter((g) => g.packages.length),
)

const usedPackageItems = computed(() => {
  const used: Record<string, number> = {}
  for (const l of cart.state.lines) if (l.clientPackageItemId) used[l.clientPackageItemId] = (used[l.clientPackageItemId] ?? 0) + 1
  return used
})

/** A session from the client's package: it pays for a matching service in the cart, or adds one. */
function usePackageItem(owned: ClientPackage, item: NonNullable<ClientPackage['items']>[number]): void {
  const target = cart.state.lines.find(
    (l) =>
      l.kind === 'service' &&
      !l.giftCardItemId &&
      !l.clientPackageItemId &&
      (l.serviceId === item.service_id || l.bookedServiceId === item.service_id),
  )
  if (target) {
    target.clientPackageItemId = item.id
    target.packageName = local(owned)
    return
  }
  const service = catalog.value?.services.find((s) => s.id === item.service_id)
  cart.add({
    kind: 'service',
    name_en: item.service?.name_en ?? service?.name_en ?? '',
    name_ar: item.service?.name_ar ?? service?.name_ar ?? null,
    unitPrice: Number(service?.price ?? item.unit_value),
    staffId: null,
    staffIds: service?.staff_ids ?? [],
    serviceId: item.service_id,
    clientPackageItemId: item.id,
    packageName: local(owned),
  })
}

function releasePackage(key: number): void {
  const line = cart.state.lines.find((l) => l.key === key)
  if (line) {
    delete line.clientPackageItemId
    delete line.packageName
  }
}

const valueCards = computed(() =>
  giftCards.value.filter((c) => c.type === 'value').map((c) => ({ code: c.code, balance: Number(c.balance) })),
)

function addTopUp(): void {
  if (!topUp.value || topUp.value <= 0) return
  cart.add({ kind: 'wallet_topup', name_en: 'Wallet top-up', name_ar: 'شحن المحفظة', unitPrice: topUp.value, staffId: null, staffIds: [] })
  topUp.value = null
}

const staffFor = (ids: string[]) => (catalog.value?.staff ?? []).filter((s) => !ids.length || ids.includes(s.id))

// ---------- Payment ----------

const walletBalance = computed(() => (client.value && clientInfo.value ? Number(clientInfo.value.wallet_balance) : null))
const ready = computed(() => cart.state.lines.length > 0 && !quoteError.value)

/** The cart as the server takes it, for the quote and for checkout. */
function cartInput(): Omit<CheckoutInput, 'payments'> {
  return {
    branch_id: branchId.value ?? '',
    ...(client.value
      ? { client_id: client.value.id }
      : newClient.value
        ? {
            client: {
              first_name: newClient.value.first_name,
              last_name: newClient.value.last_name || null,
              mobile: newClient.value.mobile,
            },
          }
        : { guest_name: guestName.value || null }),
    notes: notes.value || null,
    ...(cart.state.discountMode === 'percent' ? { discount_percent: cart.state.discount || 0 } : { discount: cart.state.discount || 0 }),
    ...(cart.state.voucher ? { voucher_code: cart.state.voucher } : {}),
    lines: cart.state.lines.map((l) => ({
      kind: l.kind,
      ...(l.appointmentLineId ? { appointment_line_id: l.appointmentLineId } : {}),
      ...(l.serviceId ? { service_id: l.serviceId } : {}),
      ...(l.productId ? { product_id: l.productId, quantity: l.quantity } : {}),
      ...(l.packageId ? { package_id: l.packageId } : {}),
      ...(l.bundleId ? { bundle_id: l.bundleId, bundle_key: l.bundleKey } : {}),
      ...(l.kind === 'wallet_topup' ? { amount: l.unitPrice } : {}),
      ...(l.giftCardItemId ? { gift_card_item_id: l.giftCardItemId } : {}),
      ...(l.clientPackageItemId ? { client_package_item_id: l.clientPackageItemId } : {}),
      ...(l.kind === 'gift_card' && l.gift
        ? {
            gift_type: l.gift.type,
            ...(l.gift.type === 'value'
              ? { amount: l.gift.amount }
              : { services: (l.gift.services ?? []).map((g) => ({ service_id: g.service_id, quantity: g.quantity })) }),
            recipient_name: l.gift.recipient_name,
            recipient_mobile: l.gift.recipient_mobile,
            message: l.gift.message,
            expires_on: l.gift.expires_on,
          }
        : {}),
      staff_member_id: l.appointmentLineId ? null : l.staffId,
      ...(l.booking ? { booking: { date: l.booking.date, time: l.booking.time } } : {}),
      ...(l.kind === 'service' && !l.appointmentLineId && l.staffId ? { staff_requested: l.staffRequested ?? true } : {}),
      ...(l.discountMode === 'percent' ? { discount_percent: l.discount || 0 } : { discount: l.discount || 0 }),
    })),
  }
}

// ---------- Discount voucher: checked by a quote before it is kept on the cart ----------

const voucherInput = ref('')
const voucherError = ref('')
const voucherChecking = ref(false)

async function applyVoucher(): Promise<void> {
  const code = voucherInput.value.trim().toUpperCase()
  if (!code || !branchId.value || !cart.state.lines.length) return
  voucherChecking.value = true
  voucherError.value = ''
  try {
    await posApi.quote({ ...cartInput(), voucher_code: code })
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

// ---------- Quote: the server's prices, with deals, memberships and packages ----------

const quote = ref<CartQuote | null>(null)
const quoteKey = ref('')
const quoteError = ref('')
let quoteAbort: AbortController | null = null

const cartKey = computed(() => JSON.stringify([cartInput(), cart.state.lines.length]))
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
      quote.value = await posApi.quote(cartInput(), quoteAbort.signal)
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
      quoteError.value = invalid ? (Object.values(invalid.errors ?? {})[0]?.[0] ?? invalid.message) : ''
    }
  },
  { debounce: 250 },
)

const quoted = computed(() => (quote.value && quoteKey.value === cartKey.value ? quote.value : null))

/** A cart line's prices: from the quote (a bundle adds up its services), else worked out here. */
function lineRow(key: number): { gross: number; discount: number; total: number; label: string | null; source: string | null } | undefined {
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
    offers: Number(q.offers),
    voucher: Number(q.voucher ?? 0),
    discount: Number(q.discount),
    net: Number(q.net),
    vat: Number(q.vat),
    total: Number(q.total),
  }
})

async function pay(payments: PaymentRow[], keepChange: boolean): Promise<void> {
  if (!branchId.value) return
  saving.value = true
  payError.value = ''
  const input: CheckoutInput = {
    ...cartInput(),
    draft_id: draftId.value,
    keep_change: keepChange,
    payments: payments.map((p) => ({
      method: p.method,
      amount: Number(p.amount),
      reference: p.reference || null,
      gift_card_code: p.giftCode ?? null,
    })),
  }
  try {
    issued.value = await posApi.checkout(input)
    paying.value = false
    resetSale() // the sale is paid: its saved copy and held times went with it
    void loadCatalog()
  } catch (e) {
    const invalid = validationErrors(e)
    payError.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}

// ---------- Reserve: hold the bookings until the end of the day, unpaid ----------

const canReserve = computed(
  () =>
    !!client.value &&
    session.can('bookings.manage') &&
    cart.state.lines.length > 0 &&
    // A bundle is paid for whole at once, so a cart with one is not booked without paying.
    cart.state.lines.every((l) => l.kind === 'service' && l.booking && l.staffId && !l.appointmentLineId && !l.bundleKey),
)
const reserving = ref(false)

async function reserve(): Promise<void> {
  if (!client.value || !branchId.value) return
  reserving.value = true
  try {
    const visits = await posApi.reserve({
      branch_id: branchId.value,
      draft_id: draftId.value,
      client_id: client.value.id,
      notes: notes.value || null,
      lines: cart.state.lines.map((l) => ({
        service_id: l.serviceId!,
        staff_member_id: l.staffId!,
        staff_requested: l.staffRequested ?? true,
        booking: { date: l.booking!.date, time: l.booking!.time },
      })),
    })
    toast.success(t('pos.booking.reserved', { codes: visits.map((v) => v.code).join(', ') }))
    const kept = client.value
    resetSale()
    client.value = kept
    clientInfo.value = await posApi.client(kept.id, branchId.value)
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
  } finally {
    reserving.value = false
  }
}

// ---------- Unfinished sales: the cart is saved as it is built ----------

const newId = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
        (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16),
      )
const draftId = ref<string>(newId())
/** Saved on the server at least once (so emptying it must be saved too). */
let savedOnce = false
let restoring = false
const draftKey = computed(() => `pos.draft.${session.user?.id ?? ''}.${branchId.value ?? ''}`)
const remember = (id: string | null) => {
  try {
    if (id) localStorage.setItem(draftKey.value, id)
    else localStorage.removeItem(draftKey.value)
  } catch {
    /* storage unavailable: the server copy is still listed under unfinished sales */
  }
}

/** What is needed to put the sale back as it was. */
function snapshot(): Record<string, unknown> {
  return {
    cart: JSON.parse(JSON.stringify(cart.state)) as CartState,
    client: client.value,
    newClient: newClient.value,
    guestName: guestName.value,
    notes: notes.value,
    giftCards: giftCards.value,
    bookingMode: bookingMode.value,
  }
}
const saleLabel = () =>
  client.value
    ? (locale.value === 'ar' && client.value.full_name_ar) || client.value.full_name
    : newClient.value?.first_name
      ? `${newClient.value.first_name} ${newClient.value.last_name ?? ''}`.trim()
      : guestName.value || null

async function saveDraft(): Promise<void> {
  if (restoring || !branchId.value) return
  const items = cart.state.lines.length
  if (!items && !savedOnce) return
  try {
    await posApi.saveDraft(draftId.value, branchId.value, {
      client_id: client.value?.id ?? null,
      label: saleLabel(),
      items,
      total: totals.value.total,
      payload: snapshot(),
    })
    savedOnce = true
    remember(items ? draftId.value : null)
  } catch {
    /* saving again at the next change */
  }
}
watchDebounced(
  () => JSON.stringify([snapshot(), totals.value.total]),
  () => void saveDraft(),
  { debounce: 800 },
)
// Leaving the page saves at once.
onBeforeRouteLeave(async () => {
  await saveDraft()
})

/** A fresh, empty sale. The one before stays saved, unless it was paid or discarded. */
function resetSale(): void {
  restoring = true
  cart.clear()
  client.value = null
  newClient.value = null
  guestName.value = null
  notes.value = ''
  giftCards.value = []
  heldKeys.value = new Set()
  draftId.value = newId()
  savedOnce = false
  remember(null)
  void nextTick(() => (restoring = false))
}

/** Puts a saved sale back on the till, and holds its booked times again. */
async function resume(id: string, announce = true): Promise<boolean> {
  try {
    const draft = await posApi.draft(id)
    if (!draft.items || draft.branch_id !== branchId.value) return false
    const p = draft.payload
    restoring = true
    cart.restore(p.cart as CartState)
    client.value = (p.client as PickedClient | null) ?? null
    newClient.value = (p.newClient as NewClient | null) ?? null
    guestName.value = (p.guestName as string | null) ?? null
    notes.value = (p.notes as string) ?? ''
    giftCards.value = (p.giftCards as GiftCard[]) ?? []
    bookingMode.value = (p.bookingMode as 'appointment' | 'walk_in') ?? 'appointment'
    draftId.value = id
    savedOnce = true
    remember(id)
    await nextTick()
    restoring = false
    await rehold()
    if (announce) toast.success(t('pos.drafts.restored', { name: saleLabel() ?? t('pos.drafts.no_client') }))
    return true
  } catch {
    restoring = false
    return false
  }
}

/** On opening the till: the sale this cashier left unfinished here, if any. */
async function resumeLast(): Promise<void> {
  let id: string | null = null
  try {
    id = localStorage.getItem(draftKey.value)
  } catch {
    id = null
  }
  if (id && !(await resume(id))) remember(null)
}

/** Another sale: this one stays under unfinished sales. */
async function newSale(): Promise<void> {
  await saveDraft()
  resetSale()
  toast.success(t('pos.drafts.parked'))
}

/** Throws the sale away: its saved copy and held times go. */
async function discardSale(): Promise<void> {
  const id = draftId.value
  resetSale()
  try {
    await posApi.removeDraft(id)
  } catch {
    /* already gone */
  }
}

const draftsOpen = ref(false)
function openDrafts(): void {
  if (branchId.value) draftsOpen.value = true
}
async function pickDraft(id: string): Promise<void> {
  await saveDraft()
  draftsOpen.value = false
  resetSale()
  await resume(id)
}
const draftCount = ref(0)
async function countDrafts(): Promise<void> {
  if (!branchId.value) return
  try {
    draftCount.value = (await posApi.drafts(branchId.value, { except: draftId.value, per_page: 1 })).meta.all
  } catch {
    draftCount.value = 0
  }
}
watch([branchId, draftId, draftsOpen], () => void countDrafts())
useIntervalFn(() => void countDrafts(), 60_000)

// ---------- Held times: a booked time in the cart is held, so other tills see it taken ----------

const heldKeys = ref(new Set<number>())
const durationOf = (serviceId?: string) => catalog.value?.services.find((s) => s.id === serviceId)?.duration_minutes ?? null

async function holdTime(key: number, undo: () => void): Promise<boolean> {
  const line = cart.state.lines.find((l) => l.key === key)
  if (!line?.booking || !line.staffId || !line.serviceId || !branchId.value) return true
  try {
    await posApi.hold({
      branch_id: branchId.value,
      draft_id: draftId.value,
      line_key: key,
      service_id: line.serviceId,
      staff_member_id: line.staffId,
      date: line.booking.date,
      time: line.booking.time,
      duration_minutes: durationOf(line.serviceId),
    })
    heldKeys.value = new Set([...heldKeys.value, key])
    return true
  } catch (e) {
    const invalid = validationErrors(e)
    toast.error(invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong')))
    undo()
    return false
  }
}

/** After resuming: keep the times still held, hold the others again, flag those now taken. */
async function rehold(): Promise<void> {
  const still = new Set((await posApi.renewHolds(draftId.value).catch(() => [])).map((h) => h.line_key))
  heldKeys.value = still
  for (const line of cart.state.lines.filter((l) => l.booking && l.staffId && !still.has(l.key))) {
    const ok = await holdTime(line.key, () => (line.holdLost = true))
    if (ok) line.holdLost = false
  }
}

// A booked line taken out of the cart lets its time go.
watch(
  () => cart.state.lines.filter((l) => l.booking).map((l) => l.key),
  (now, before) => {
    for (const key of before ?? []) {
      if (!now.includes(key) && heldKeys.value.has(key)) {
        void posApi.releaseHold(draftId.value, key).catch(() => undefined)
        const next = new Set(heldKeys.value)
        next.delete(key)
        heldKeys.value = next
      }
    }
  },
)
// The till is open: its held times run on.
useIntervalFn(() => {
  if (heldKeys.value.size) void posApi.renewHolds(draftId.value).catch(() => undefined)
}, 5 * 60_000)

function printReceipt(): void {
  if (!issued.value) return
  window.open(router.resolve({ name: 'invoice.print', params: { id: issued.value.id } }).href, '_blank', 'width=420,height=720')
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.pos')">
      <template #actions>
        <select
          v-if="branches.length > 1"
          :value="branchId"
          class="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
          :aria-label="t('bookings.branch')"
          @change="choose(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ local({ name_en: b.name_en, name_ar: b.name_ar }) }}</option>
        </select>
        <AppButton :icon="FileClock" @click="openDrafts">
          {{ t('pos.drafts.title') }}
          <span v-if="draftCount" class="rounded-full bg-warning-soft px-1.5 text-xs font-semibold text-warning tabular-nums">{{
            draftCount
          }}</span>
        </AppButton>
        <AppButton v-if="cart.state.lines.length" :icon="Plus" @click="newSale">{{ t('pos.drafts.new_sale') }}</AppButton>
        <TillButton :branch-id="branchId" />
        <AppButton v-if="session.can('sales.cash_out_approve')" :to="{ name: 'cash-outs' }">{{ t('shifts.cash_outs') }}</AppButton>
        <template v-if="session.can('sales.view')">
          <AppButton :to="{ name: 'shifts' }">{{ t('shifts.title') }}</AppButton>
          <AppButton :to="{ name: 'gift-cards' }">{{ t('gift.title') }}</AppButton>
          <AppButton :to="{ name: 'invoices' }">{{ t('pos.invoices') }}</AppButton>
        </template>
      </template>
    </PageHeader>

    <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <!-- Catalogue -->
      <section class="flex min-h-[32rem] flex-col rounded-(--radius-card) bg-surface shadow-(--shadow-card)">
        <nav v-tab-bar class="tab-bar gap-1 tab-bar-line px-3 pt-2" :aria-label="t('pos.catalog')">
          <button
            v-for="item in catalogTabs"
            :key="item.key"
            type="button"
            class="flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap"
            :class="tab === item.key ? 'border-primary font-medium text-ink' : 'border-transparent text-muted hover:text-ink'"
            :data-active="tab === item.key"
            @click="tab = item.key"
          >
            <component :is="item.icon" class="size-4" /> {{ item.label }}
            <span v-if="'count' in item && item.count" class="rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white">{{
              item.count
            }}</span>
          </button>
        </nav>

        <div v-if="tab === 'services' || tab === 'products'" class="flex flex-1 flex-col p-4">
          <div v-if="tab === 'services'" class="mb-3 flex flex-wrap items-center gap-3">
            <div class="inline-flex rounded-lg border border-line p-0.5" role="radiogroup" :aria-label="t('pos.booking.mode')">
              <button
                v-for="m in ['appointment', 'walk_in'] as const"
                :key="m"
                type="button"
                role="radio"
                :aria-checked="bookingMode === m"
                class="rounded-md px-3 py-1.5 text-sm"
                :class="bookingMode === m ? 'bg-primary font-medium text-white' : 'text-ink-soft hover:text-ink'"
                @click="bookingMode = m"
              >
                {{ t(`pos.booking.${m}`) }}
              </button>
            </div>
            <div
              v-if="bookingMode === 'appointment'"
              class="inline-flex rounded-lg bg-surface-muted p-0.5 text-xs"
              role="radiogroup"
              :aria-label="t('pos.booking.order')"
            >
              <button
                v-for="o in ['staff_first', 'time_first'] as const"
                :key="o"
                type="button"
                role="radio"
                :aria-checked="bookingOrder === o"
                class="rounded-md px-2.5 py-1"
                :class="bookingOrder === o ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink'"
                @click="bookingOrder = o"
              >
                {{ t(`pos.booking.${o}`) }}
              </button>
            </div>
            <label v-else class="flex items-center gap-2 text-sm text-ink-soft">
              <input v-model="chooseBeautician" type="checkbox" class="size-4 rounded border-line accent-primary" />
              {{ t('pos.booking.specific_staff') }}
            </label>
          </div>
          <div class="relative mb-3">
            <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              v-model="term"
              type="search"
              class="h-10 w-full rounded-lg border border-line ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
              :placeholder="tab === 'products' ? t('pos.search_products') : t('pos.search_services')"
              :aria-label="t('common.search')"
              @keydown.enter.prevent="onSearchEnter"
            />
          </div>
          <div v-if="tab === 'services' && catalog?.deals.length" class="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
            <Tag class="size-3.5 text-success" />
            <span v-for="d in catalog.deals" :key="d.id" class="rounded-full bg-success-soft px-2.5 py-0.5 text-success">{{
              local(d)
            }}</span>
          </div>
          <CategoryFilter v-if="categories.length > 1" v-model="category" :categories="categories" :storage-key="tab" class="mb-3" />

          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
            <template v-if="tab === 'services'">
              <button
                v-for="s in services"
                :key="s.id"
                type="button"
                class="flex min-h-20 flex-col justify-between rounded-lg border border-line border-s-4 p-3 text-start hover:border-line-strong hover:shadow-sm"
                :style="{ borderInlineStartColor: s.color ?? 'var(--color-line-strong)' }"
                @click="addService(s)"
              >
                <span class="text-sm leading-snug font-medium text-ink">{{ local(s) }}</span>
                <span class="mt-1 flex justify-between text-xs text-muted"
                  ><span>{{ t('bookings.duration_m', { m: s.duration_minutes }) }}</span
                  ><span class="font-semibold text-ink">{{ format.money(s.price) }}</span></span
                >
              </button>
            </template>
            <template v-else>
              <button
                v-for="p in products"
                :key="p.id"
                type="button"
                class="flex min-h-20 flex-col justify-between rounded-lg border border-line p-3 text-start hover:border-line-strong hover:shadow-sm disabled:opacity-50"
                :disabled="Number(p.on_hand) <= 0"
                @click="addProduct(p)"
              >
                <span class="flex items-start gap-1.5 text-sm leading-snug font-medium text-ink"
                  ><Package class="mt-0.5 size-3.5 shrink-0 text-subtle" />{{ local(p) }}</span
                >
                <span class="mt-1 flex justify-between text-xs text-muted"
                  ><span>{{ t('pos.in_stock', { n: Number(p.on_hand) }) }}</span
                  ><span class="font-semibold text-ink">{{ format.money(p.price) }}</span></span
                >
              </button>
            </template>
          </div>
          <p v-if="(tab === 'services' ? services : products).length === 0" class="py-8 text-center text-sm text-muted">
            {{ t('common.no_results') }}
          </p>
        </div>

        <div v-else-if="tab === 'visits'" class="p-4">
          <p v-if="!client" class="text-sm text-muted">{{ t('pos.choose_client_for_visits') }}</p>
          <p v-else-if="!clientInfo?.visits.length" class="text-sm text-muted">{{ t('pos.no_unpaid_visits') }}</p>
          <ul class="flex flex-col gap-2">
            <li
              v-for="visit in clientInfo?.visits"
              :key="visit.id"
              class="flex items-center justify-between gap-3 rounded-lg border border-line p-3"
            >
              <div class="min-w-0">
                <p class="text-sm font-medium text-ink">
                  <span dir="ltr">{{ clock(visit.starts_at, timezone) }}</span> ·
                  {{ (visit.lines ?? []).map((l) => local(l.service)).join(' · ') }}
                </p>
                <p class="text-xs text-muted">
                  {{ visit.code }} · {{ t(`bookings.statuses.${visit.status}`) }} ·
                  {{ (visit.lines ?? []).map((l) => (l.staff ? local(l.staff) : t('bookings.any_staff'))).join(', ') }}
                </p>
              </div>
              <AppButton
                size="sm"
                :disabled="(visit.lines ?? []).every((l) => cart.state.lines.some((c) => c.appointmentLineId === l.id))"
                @click="addVisit(visit)"
              >
                {{ t('pos.add') }} · {{ format.money(visit.total) }}
              </AppButton>
            </li>
          </ul>
        </div>

        <div v-else-if="tab === 'packages'" class="flex flex-col gap-5 p-4">
          <p v-if="!packageGroups.length" class="text-sm text-muted">{{ t('offers.no_packages') }}</p>
          <section v-for="group in packageGroups" :key="group.kind">
            <h3 class="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{{ t(`offers.kinds_plural.${group.kind}`) }}</h3>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
              <button
                v-for="p in group.packages"
                :key="p.id"
                type="button"
                class="flex flex-col gap-1 rounded-lg border border-line border-s-4 p-3 text-start hover:border-line-strong hover:shadow-sm disabled:opacity-50"
                :style="{ borderInlineStartColor: p.color ?? 'var(--color-line-strong)' }"
                :disabled="p.kind !== 'bundle' && !client"
                :title="p.kind !== 'bundle' && !client ? t('offers.choose_client_first') : ''"
                @click="addPackage(p)"
              >
                <span class="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Crown v-if="p.kind === 'membership'" class="size-3.5 text-warning" />{{ local(p) }}
                </span>
                <span class="text-xs text-muted">{{
                  (p.items ?? []).map((i) => `${local({ name_en: i.name_en ?? '', name_ar: i.name_ar })} ×${i.quantity}`).join(' · ')
                }}</span>
                <span class="mt-1 flex justify-between text-xs">
                  <span class="text-muted">
                    <template v-if="p.discount_percent">−{{ Number(p.discount_percent) }}% · </template>
                    <template v-if="p.validity_days">{{ t('offers.valid_days', { n: p.validity_days }) }}</template>
                  </span>
                  <span class="font-semibold text-ink">{{ format.money(p.price) }}</span>
                </span>
              </button>
            </div>
          </section>
          <p v-if="!client" class="text-xs text-muted">{{ t('offers.choose_client_first') }}</p>
        </div>

        <GiftCardSeller v-else-if="tab === 'gift'" :services="catalog?.services ?? []" :months="giftMonths" @add="addGift" />

        <div v-else class="max-w-sm p-4">
          <p v-if="!client" class="text-sm text-muted">{{ t('pos.choose_client_for_wallet') }}</p>
          <template v-else>
            <p class="mb-3 text-sm">{{ t('pos.wallet_balance', { amount: format.money(clientInfo?.wallet_balance ?? 0) }) }}</p>
            <label class="mb-1.5 block text-sm font-medium text-ink-soft" for="top-up">{{ t('pos.top_up_amount') }}</label>
            <div class="flex gap-2">
              <input
                id="top-up"
                v-model.number="topUp"
                type="number"
                min="1"
                step="1"
                dir="ltr"
                class="h-10 w-40 rounded-lg border border-line px-3 text-sm"
              />
              <AppButton :disabled="!topUp" @click="addTopUp">{{ t('pos.add') }}</AppButton>
            </div>
            <div class="mt-2 flex gap-2">
              <button
                v-for="v in [100, 200, 500, 1000]"
                :key="v"
                type="button"
                class="rounded-full border border-line px-3 py-1 text-xs"
                @click="topUp = v"
              >
                {{ v }}
              </button>
            </div>
            <p class="mt-3 text-xs text-muted">{{ t('pos.top_up_hint') }}</p>
          </template>
        </div>
      </section>

      <!-- Cart -->
      <section
        class="flex flex-col rounded-(--radius-card) bg-surface shadow-(--shadow-card) xl:sticky xl:top-4 xl:max-h-[calc(100vh-8rem)]"
        :aria-label="t('pos.cart')"
      >
        <div class="border-b border-line p-4">
          <ClientPicker v-model:client="client" v-model:new-client="newClient" v-model:guest-name="guestName" allow-guest />
          <p v-if="walletBalance" class="mt-2 text-xs text-success">
            {{ t('pos.wallet_balance', { amount: format.money(walletBalance) }) }}
          </p>
          <ClientPackages
            v-if="clientInfo?.packages.length"
            :packages="clientInfo.packages"
            :used-items="usedPackageItems"
            @use-item="usePackageItem"
          />
          <GiftCardRedeemer v-model="giftCards" class="mt-3" :used-items="usedGiftItems" @use-item="useGiftItem" />
        </div>

        <div class="flex-1 overflow-y-auto">
          <p v-if="!cart.state.lines.length" class="p-8 text-center text-sm text-muted">{{ t('pos.empty_cart') }}</p>
          <ul class="divide-y divide-line">
            <li v-for="line in cart.state.lines" :key="line.key" class="px-4 py-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-ink">{{ local(line) }}</p>
                  <p v-if="line.note" class="text-xs text-muted" dir="auto">{{ line.note }}</p>
                  <p v-if="line.booking" class="mt-0.5 flex items-center gap-1 text-xs text-primary">
                    <CalendarClock class="size-3" /> {{ bookingLabel(line) }}
                    <span
                      v-if="heldKeys.has(line.key)"
                      class="ms-1 inline-flex items-center gap-0.5 rounded bg-success-soft px-1 text-[10px] font-medium text-success"
                      :title="t('pos.drafts.held_hint')"
                      ><Lock class="size-2.5" />{{ t('pos.drafts.held') }}</span
                    >
                  </p>

                  <p v-else-if="line.kind === 'service' && !line.appointmentLineId" class="mt-0.5 text-xs text-muted">
                    {{ t('pos.booking.walk_in_line') }}
                  </p>
                  <p v-if="line.holdLost" class="mt-0.5 flex items-center gap-1 text-xs font-medium text-danger">
                    {{ t('pos.drafts.time_lost') }}
                    <button type="button" class="underline" @click="editBooking(line.key)">{{ t('pos.drafts.choose_again') }}</button>
                  </p>
                  <p v-if="line.bundleName" class="mt-0.5 flex items-center gap-1 text-xs text-info">
                    <Layers class="size-3" /> {{ t('offers.in_bundle', { name: local(line.bundleName) }) }}
                  </p>
                  <p v-if="line.packageName" class="mt-0.5 flex items-center gap-1 text-xs text-info">
                    <Layers class="size-3" /> {{ t('offers.paid_by_package', { name: line.packageName }) }}
                    <button type="button" class="underline" @click="releasePackage(line.key)">{{ t('gift.dont_use') }}</button>
                  </p>
                  <p v-if="line.giftCode" class="mt-0.5 flex items-center gap-1 text-xs text-brand">
                    <Gift class="size-3" /> {{ t('gift.paid_by', { code: line.giftCode }) }}
                    <button type="button" class="underline" @click="releaseGift(line.key)">{{ t('gift.dont_use') }}</button>
                  </p>
                </div>
                <div class="text-end">
                  <p class="text-sm font-semibold">{{ format.money(lineRow(line.key)?.total ?? 0) }}</p>
                  <p v-if="lineRow(line.key)?.label && lineRow(line.key)?.source !== 'package'" class="text-xs text-success">
                    {{ lineRow(line.key)?.label }}
                  </p>
                  <p v-if="(lineRow(line.key)?.discount ?? 0) > 0" class="text-xs text-muted line-through">
                    {{ format.money(lineRow(line.key)?.gross ?? 0) }}
                  </p>
                </div>
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <AppButton v-if="line.booking" size="sm" :icon="Pencil" @click="editBooking(line.key)">{{
                  t('pos.booking.change')
                }}</AppButton>
                <AppButton
                  v-else-if="line.bundleKey && line.kind === 'service' && bookingMode === 'appointment'"
                  size="sm"
                  variant="primary"
                  :icon="CalendarClock"
                  @click="editBooking(line.key, false)"
                  >{{ t('offers.choose_time') }}</AppButton
                >
                <select
                  v-else-if="line.kind === 'service' && !line.appointmentLineId"
                  v-model="line.staffId"
                  class="h-8 rounded-lg border border-line bg-surface px-2 text-xs"
                  :aria-label="t('bookings.staff')"
                >
                  <option :value="null">{{ t('bookings.any_staff') }}</option>
                  <option v-for="s in staffFor(line.staffIds)" :key="s.id" :value="s.id">{{ local(s) }}</option>
                </select>
                <div v-if="line.kind === 'product' && !line.bundleKey" class="flex items-center rounded-lg border border-line">
                  <button
                    type="button"
                    class="grid size-8 place-items-center"
                    :aria-label="t('pos.less')"
                    @click="line.quantity = Math.max(1, line.quantity - 1)"
                  >
                    <Minus class="size-3.5" />
                  </button>
                  <span class="w-8 text-center text-sm">{{ line.quantity }}</span>
                  <button type="button" class="grid size-8 place-items-center" :aria-label="t('pos.more')" @click="line.quantity++">
                    <Plus class="size-3.5" />
                  </button>
                </div>
                <div
                  v-if="
                    canDiscount &&
                    ['service', 'product'].includes(line.kind) &&
                    !line.giftCardItemId &&
                    !line.clientPackageItemId &&
                    !line.bundleKey &&
                    !onOffer(line.key)
                  "
                  class="flex items-center gap-1 text-xs text-muted"
                >
                  {{ t('pos.discount') }}
                  <DiscountInput
                    v-model="line.discount"
                    :mode="line.discountMode ?? 'amount'"
                    size="sm"
                    :label="t('pos.line_discount', { name: local(line) })"
                    @update:mode="(m) => (line.discountMode = m)"
                  />
                </div>
                <button
                  type="button"
                  class="ms-auto grid size-8 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
                  :aria-label="line.bundleKey ? t('offers.remove_bundle') : t('common.delete')"
                  :title="line.bundleKey ? t('offers.remove_bundle') : undefined"
                  @click="cart.remove(line.key)"
                >
                  <Trash2 class="size-4" />
                </button>
              </div>
              <p
                v-if="line.kind === 'product' && line.onHand !== undefined && line.quantity > line.onHand"
                class="mt-1 text-xs text-danger"
              >
                {{ t('pos.in_stock', { n: line.onHand }) }}
              </p>
            </li>
          </ul>
        </div>

        <div class="border-t border-line p-4">
          <div v-if="cart.state.lines.length" class="mb-3">
            <div
              v-if="cart.state.voucher"
              class="flex items-center justify-between gap-2 rounded-lg border border-success/40 bg-success-soft px-3 py-2 text-sm"
            >
              <span class="flex min-w-0 items-center gap-2">
                <TicketPercent class="size-4 shrink-0 text-success" />
                <span class="font-mono font-semibold tracking-wide" dir="ltr">{{ cart.state.voucher }}</span>
                <span v-if="quoted?.voucher_info" class="truncate text-xs text-muted">{{ local(quoted.voucher_info) }}</span>
              </span>
              <button
                type="button"
                class="grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-danger-soft hover:text-danger"
                :aria-label="t('pos.voucher_remove')"
                @click="removeVoucher"
              >
                <X class="size-4" />
              </button>
            </div>
            <form v-else class="flex gap-2" @submit.prevent="applyVoucher">
              <div class="relative min-w-0 flex-1">
                <TicketPercent class="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                <input
                  v-model="voucherInput"
                  dir="ltr"
                  class="h-9 w-full rounded-lg border border-line bg-surface ps-8 pe-2 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case"
                  :class="voucherError ? 'border-danger' : ''"
                  :placeholder="t('pos.voucher_code')"
                  :aria-label="t('pos.voucher_code')"
                  :aria-invalid="!!voucherError"
                  @input="voucherError = ''"
                />
              </div>
              <AppButton type="submit" :loading="voucherChecking" :disabled="!voucherInput.trim()">{{ t('pos.voucher_apply') }}</AppButton>
            </form>
            <p v-if="voucherError" class="mt-1 text-xs text-danger" role="alert">{{ voucherError }}</p>
          </div>
          <div v-if="canDiscount && cart.state.lines.length" class="mb-3 flex items-center justify-between gap-2 text-sm">
            <label for="cart-discount" class="text-muted">{{ t('pos.cart_discount') }}</label>
            <DiscountInput
              id="cart-discount"
              v-model="cart.state.discount"
              v-model:mode="cart.state.discountMode"
              :label="t('pos.cart_discount')"
            />
          </div>
          <p v-if="canDiscount && cart.state.lines.length" class="-mt-2 mb-3 text-[11px] text-muted">{{ t('pos.cart_discount_hint') }}</p>
          <dl class="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
            <template v-if="totals.covered > 0">
              <dt class="text-muted">{{ t('gift.paid_by_card') }}</dt>
              <dd class="text-end">−{{ format.money(totals.covered) }}</dd>
            </template>
            <template v-if="totals.offers > 0">
              <dt class="text-muted">{{ t('offers.offers') }}</dt>
              <dd class="text-end text-success">−{{ format.money(totals.offers) }}</dd>
            </template>
            <template v-if="totals.voucher > 0">
              <dt class="text-muted">{{ t('pos.voucher', { code: cart.state.voucher }) }}</dt>
              <dd class="text-end text-success">−{{ format.money(totals.voucher) }}</dd>
            </template>
            <template v-if="totals.discount > 0">
              <dt class="text-muted">{{ t('pos.discount') }}</dt>
              <dd class="text-end">−{{ format.money(totals.discount) }}</dd>
            </template>
            <dt class="text-muted">{{ t('pos.total_excl_vat') }}</dt>
            <dd class="text-end">{{ format.money(totals.net) }}</dd>
            <dt class="text-muted">{{ t('pos.vat', { rate: vatRate }) }}</dt>
            <dd class="text-end">{{ format.money(totals.vat) }}</dd>
            <dt class="text-base font-semibold">{{ t('pos.total') }}</dt>
            <dd class="text-end text-xl font-bold">{{ format.money(totals.total) }}</dd>
          </dl>
          <input
            v-model="notes"
            class="mt-3 h-9 w-full rounded-lg border border-line px-3 text-sm"
            :placeholder="t('pos.note')"
            :aria-label="t('pos.note')"
          />
          <p v-if="quoteError" class="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger" role="alert">{{ quoteError }}</p>
          <div class="mt-3 flex gap-2">
            <AppButton :disabled="!cart.state.lines.length" @click="discardSale">{{ t('pos.clear') }}</AppButton>
            <AppButton v-if="canReserve" :loading="reserving" :title="t('pos.booking.reserve_hint')" @click="reserve">{{
              t('pos.booking.reserve')
            }}</AppButton>
            <AppButton variant="primary" size="lg" block :disabled="!ready" @click="((payError = ''), (paying = true))">
              {{ t('pos.pay') }} {{ format.money(totals.total) }}
            </AppButton>
          </div>
        </div>
      </section>
    </div>

    <ServiceBooking
      v-model:open="bookingOpen"
      :service="booking?.service ?? null"
      :staff="catalog?.staff ?? []"
      :branch-id="branchId ?? ''"
      :timezone="timezone"
      :order="bookingOrder"
      :walk-in="booking?.walkIn ?? false"
      :taken="takenTimes"
      :initial="editingLine ? { staffId: editingLine.staffId, date: editingLine.booking?.date } : null"
      :cart="draftId"
      @pick="onBooked"
    />

    <PaymentDialog
      v-model:open="paying"
      :total="totals.total"
      :wallet-balance="walletBalance"
      :gift-cards="valueCards"
      :saving="saving"
      :error="payError"
      @pay="pay"
    />

    <UnfinishedSales
      v-if="branchId"
      v-model:open="draftsOpen"
      :branch-id="branchId"
      :current="draftId"
      @resume="pickDraft"
      @changed="countDrafts"
    />

    <AppDialog :open="issued !== null" :title="t('pos.paid_title')" @update:open="(v) => !v && (issued = null)">
      <InvoiceReceipt v-if="issued" :invoice="issued" />
      <template #footer>
        <AppButton @click="issued = null">{{ t('pos.new_sale') }}</AppButton>
        <AppButton variant="primary" :icon="Printer" @click="printReceipt">{{ t('pos.print') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
