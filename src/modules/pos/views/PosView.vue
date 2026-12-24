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
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { posApi, type CheckoutInput } from '@/modules/pos/api'
import { overCapacityHeader, useCart } from '@/modules/pos/cart'
import { checkoutInput } from '@/modules/pos/composables/checkoutInput'
import { useGiftCardLines } from '@/modules/pos/composables/useGiftCardLines'
import { usePackageLines } from '@/modules/pos/composables/usePackageLines'
import { useCartQuote } from '@/modules/pos/composables/useCartQuote'
import { useHeldSale } from '@/modules/pos/composables/useHeldSale'
import { useHeldTimes } from '@/modules/pos/composables/useHeldTimes'
import { useCatalogLines } from '@/modules/pos/composables/useCatalogLines'
import { useReserve } from '@/modules/pos/composables/useReserve'
import { useServiceBooking } from '@/modules/pos/composables/useServiceBooking'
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
import ServiceBooking from '@/modules/pos/components/ServiceBooking.vue'
import TillButton from '@/modules/pos/shifts/TillButton.vue'
import UnfinishedSales from '@/modules/pos/components/UnfinishedSales.vue'
import type { PaymentRow } from '@/modules/pos/types'
import { useSettings } from '@/modules/settings/store'
import type { GiftCard, Invoice, PosCatalog, PosClient } from '@/types/api'
import { useLocalName } from '@/composables/useLocalName'

/**
 * The till. One cart for the client's booked services, walk-in services, products and a
 * wallet top-up, paid in one go with one or several methods.
 */
const { t } = useI18n()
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

const {
  bookingMode,
  bookingOrder,
  chooseBeautician,
  booking,
  bookingOpen,
  takenTimes,
  editingLine,
  onBooked,
  editBooking,
  bookingLabel,
  addService,
  nextBundleSession,
} = useServiceBooking(cart, catalog, (key, undo) => holdTime(key, undo))
const { addProduct, addVisit, addTopUp } = useCatalogLines(cart, timezone)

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

const valueCards = computed(() =>
  giftCards.value.filter((c) => c.type === 'value').map((c) => ({ code: c.code, balance: Number(c.balance) })),
)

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
      tabby_payment_id: p.tabby?.status === 'paid' ? p.tabby.id : null,
    })),
  }
  try {
    issued.value = await posApi.checkout(input, overCapacityHeader(cart.state.lines))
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

const { canReserve, reserving, reserve } = useReserve(cart, {
  branchId,
  draftId: computed(() => draftId.value),
  client,
  clientInfo,
  notes,
  reset: () => resetSale(),
})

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
      <section class="flex min-h-[32rem] min-w-0 flex-col rounded-(--radius-card) bg-surface shadow-(--shadow-card)">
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
        class="flex min-w-0 flex-col rounded-(--radius-card) bg-surface shadow-(--shadow-card) xl:sticky xl:top-4 xl:max-h-[calc(100vh-8rem)]"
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
      :branch-id="branchId"
      :draft-id="draftId"
      :client-id="client?.id ?? null"
      :client-mobile="client?.mobile ?? newClient?.mobile ?? null"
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
