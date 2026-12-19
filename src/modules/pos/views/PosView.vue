<script setup lang="ts">
import { CalendarCheck, FileClock, Gift, Layers, Plus, Printer, Scissors, ShoppingBag, Wallet } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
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
import { useCart } from '@/modules/pos/cart'
import { checkoutInput } from '@/modules/pos/composables/checkoutInput'
import { useGiftCardLines } from '@/modules/pos/composables/useGiftCardLines'
import { usePackageLines } from '@/modules/pos/composables/usePackageLines'
import { useCartQuote } from '@/modules/pos/composables/useCartQuote'
import { useHeldSale } from '@/modules/pos/composables/useHeldSale'
import { useHeldTimes } from '@/modules/pos/composables/useHeldTimes'
import CartLineItem from '@/modules/pos/components/cart/CartLineItem.vue'
import CartTotals from '@/modules/pos/components/cart/CartTotals.vue'
import CartVoucher from '@/modules/pos/components/cart/CartVoucher.vue'
import ClientPackages from '@/modules/pos/components/ClientPackages.vue'
import GiftCardRedeemer from '@/modules/pos/components/GiftCardRedeemer.vue'
import GiftCardSeller from '@/modules/pos/components/GiftCardSeller.vue'
import InvoiceReceipt from '@/modules/pos/components/InvoiceReceipt.vue'
import CatalogItems from '@/modules/pos/components/catalog/CatalogItems.vue'
import PackageShelf from '@/modules/pos/components/catalog/PackageShelf.vue'
import UnpaidVisits from '@/modules/pos/components/catalog/UnpaidVisits.vue'
import WalletTopUp from '@/modules/pos/components/catalog/WalletTopUp.vue'
import DiscountInput from '@/modules/pos/components/DiscountInput.vue'
import PaymentDialog from '@/modules/pos/components/PaymentDialog.vue'
import ServiceBooking, { type BookingPick } from '@/modules/pos/components/ServiceBooking.vue'
import TillButton from '@/modules/pos/shifts/TillButton.vue'
import UnfinishedSales from '@/modules/pos/components/UnfinishedSales.vue'
import type { PaymentRow } from '@/modules/pos/types'
import { useSettings } from '@/modules/settings/store'
import type { Appointment, GiftCard, Invoice, PosCatalog, PosClient } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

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

const client = ref<PickedClient | null>(null)
const newClient = ref<NewClient | null>(null)
const guestName = ref<string | null>(null)
const clientInfo = ref<PosClient | null>(null)
const notes = ref('')

const paying = ref(false)
const saving = ref(false)
const payError = ref('')
const issued = ref<Invoice | null>(null)

const canDiscount = computed(() => session.can('sales.discount'))
const local = useLocalName()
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

/** Visit lines already in the cart. */
const visitLinesInCart = computed(() => new Set(cart.state.lines.map((l) => l.appointmentLineId).filter((id): id is string => !!id)))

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

const { addGift, usedGiftItems, useGiftItem, releaseGift } = useGiftCardLines(cart, () => catalog.value?.services ?? [])

// ---------- Packages ----------

const { addPackage, usedPackageItems, usePackageItem, releasePackage } = usePackageLines(
  cart,
  () => catalog.value,
  // Booking, or choosing beauticians: go through the bundle's sessions one by one.
  (bundleKey) => {
    if (bookingMode.value === 'appointment' || chooseBeautician.value) nextBundleSession(bundleKey)
  },
)

/** The next session of a bundle still without its time (or beautician): choose it. */
function nextBundleSession(bundleKey: string): void {
  const appointment = bookingMode.value === 'appointment'
  const next = cart.state.lines.find(
    (l) => l.bundleKey === bundleKey && l.kind === 'service' && !l.appointmentLineId && (appointment ? !l.booking : !l.staffId),
  )
  if (next) editBooking(next.key, !appointment)
}

const valueCards = computed(() =>
  giftCards.value.filter((c) => c.type === 'value').map((c) => ({ code: c.code, balance: Number(c.balance) })),
)

function addTopUp(amount: number): void {
  cart.add({ kind: 'wallet_topup', name_en: 'Wallet top-up', name_ar: 'شحن المحفظة', unitPrice: amount, staffId: null, staffIds: [] })
}

const staffFor = (ids: string[]) => (catalog.value?.staff ?? []).filter((s) => !ids.length || ids.includes(s.id))

// ---------- Payment ----------

const walletBalance = computed(() => (client.value && clientInfo.value ? Number(clientInfo.value.wallet_balance) : null))
const ready = computed(() => cart.state.lines.length > 0 && !quoteError.value)

/** The cart as the server takes it, for the quote and for checkout. */
const cartInput = () =>
  checkoutInput({
    branchId: branchId.value,
    client: client.value,
    newClient: newClient.value,
    guestName: guestName.value,
    notes: notes.value,
    cart: cart.state,
  })

// ---------- Quote: the server's prices, with deals, memberships, packages and the voucher ----------

const { quoted, quoteError, lineRow, onOffer, totals, voucher } = useCartQuote(cart, cartInput, branchId)
const { input: voucherInput, error: voucherError, checking: voucherChecking, apply: applyVoucher, remove: removeVoucher } = voucher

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

// ---------- Unfinished sales and the booked times they hold ----------

const sale = useHeldSale(cart, branchId, { client, newClient, guestName, notes, giftCards, bookingMode }, () => totals.value.total, {
  reset: () => holds.forget(),
  resumed: () => holds.rehold(),
})
const {
  draftId,
  save: saveDraft,
  reset: resetSale,
  resumeLast,
  park: newSale,
  discard: discardSale,
  listOpen: draftsOpen,
  openList: openDrafts,
  pick: pickDraft,
  others: draftCount,
  countOthers: countDrafts,
} = sale

const durationOf = (serviceId?: string) => catalog.value?.services.find((s) => s.id === serviceId)?.duration_minutes ?? null
const holds = useHeldTimes(cart, draftId, branchId, durationOf)
const { heldKeys, hold: holdTime } = holds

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

        <CatalogItems
          v-if="tab === 'services' || tab === 'products'"
          v-model:booking-mode="bookingMode"
          v-model:booking-order="bookingOrder"
          v-model:choose-beautician="chooseBeautician"
          :tab="tab"
          :services="catalog?.services ?? []"
          :products="catalog?.products ?? []"
          :deals="catalog?.deals ?? []"
          @add-service="addService"
          @add-product="addProduct"
        />

        <UnpaidVisits
          v-else-if="tab === 'visits'"
          :has-client="!!client"
          :visits="clientInfo?.visits ?? []"
          :timezone="timezone"
          :in-cart="visitLinesInCart"
          @add="addVisit"
        />

        <PackageShelf v-else-if="tab === 'packages'" :packages="catalog?.packages ?? []" :has-client="!!client" @add="addPackage" />

        <GiftCardSeller v-else-if="tab === 'gift'" :services="catalog?.services ?? []" :months="giftMonths" @add="addGift" />

        <WalletTopUp v-else :has-client="!!client" :balance="clientInfo?.wallet_balance ?? null" @add="addTopUp" />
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
            <CartLineItem
              v-for="line in cart.state.lines"
              :key="line.key"
              :line="line"
              :row="lineRow(line.key)"
              :held="heldKeys.has(line.key)"
              :booking-label="bookingLabel(line)"
              :staff="staffFor(line.staffIds)"
              :can-discount="canDiscount"
              :on-offer="onOffer(line.key)"
              :booking-mode="bookingMode"
              @change="(patch) => Object.assign(line, patch)"
              @edit-booking="(walkIn) => editBooking(line.key, walkIn)"
              @release-package="releasePackage(line.key)"
              @release-gift="releaseGift(line.key)"
              @remove="cart.remove(line.key)"
            />
          </ul>
        </div>

        <div class="border-t border-line p-4">
          <CartVoucher
            v-if="cart.state.lines.length"
            v-model:input="voucherInput"
            v-model:error="voucherError"
            class="mb-3"
            :code="cart.state.voucher"
            :info="quoted?.voucher_info"
            :checking="voucherChecking"
            @apply="applyVoucher"
            @remove="removeVoucher"
          />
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
          <CartTotals :totals="totals" :vat-rate="vatRate" :voucher="cart.state.voucher" />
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
