import type { RouteRecordRaw } from 'vue-router'

/** pos pages inside the app layout. */
export const posRoutes: RouteRecordRaw[] = [
  {
    path: 'pos',
    name: 'pos',
    component: () => import('@/modules/pos/views/PosView.vue'),
    meta: { permission: 'sales.sell', title: 'nav.pos', section: 'nav.pos' },
  },
  {
    path: 'pos/shifts',
    name: 'shifts',
    component: () => import('@/modules/pos/shifts/ShiftListView.vue'),
    meta: { permission: 'sales.sell', title: 'shifts.title', section: 'nav.pos' },
  },
  {
    path: 'pos/cash-outs',
    name: 'cash-outs',
    component: () => import('@/modules/pos/shifts/CashOutsView.vue'),
    meta: { permission: 'sales.cash_out_approve', title: 'shifts.cash_outs', section: 'nav.pos' },
  },
  {
    path: 'pos/shifts/:id',
    name: 'shift',
    component: () => import('@/modules/pos/shifts/ShiftView.vue'),
    props: true,
    meta: { chatter: 'shift', permission: 'sales.sell', title: 'shifts.title', section: 'nav.pos' },
  },
  {
    path: 'pos/invoices',
    name: 'invoices',
    component: () => import('@/modules/pos/views/InvoiceListView.vue'),
    meta: { permission: 'sales.view', title: 'pos.invoices', section: 'nav.pos' },
  },
  {
    path: 'pos/refund-requests',
    name: 'refund-requests',
    component: () => import('@/modules/pos/views/RefundRequestsView.vue'),
    meta: { permission: 'sales.view', title: 'refunds.title', section: 'nav.pos' },
  },
  {
    path: 'pos/gift-cards',
    name: 'gift-cards',
    component: () => import('@/modules/pos/views/GiftCardListView.vue'),
    meta: { permission: 'sales.view', title: 'gift.title', section: 'nav.pos' },
  },
  {
    path: 'pos/gift-cards/:id',
    name: 'gift-card',
    component: () => import('@/modules/pos/views/GiftCardView.vue'),
    props: true,
    meta: { chatter: 'gift_card', permission: 'sales.view', title: 'gift.title', section: 'nav.pos' },
  },
  {
    path: 'pos/invoices/:id',
    name: 'invoice',
    component: () => import('@/modules/pos/views/InvoiceView.vue'),
    props: true,
    meta: { chatter: 'invoice', permission: 'sales.view', title: 'pos.invoice', section: 'nav.pos' },
  },
]

/** pos pages printed on their own, without the app layout. */
export const posPrintRoutes: RouteRecordRaw[] = [
  {
    path: '/print/gift-cards/:id',
    name: 'gift-card.print',
    component: () => import('@/modules/pos/views/GiftCardPrintView.vue'),
    props: true,
    meta: { permission: 'sales.view', title: 'gift.title' },
  },
  {
    path: '/print/invoices/:id',
    name: 'invoice.print',
    component: () => import('@/modules/pos/views/InvoicePrintView.vue'),
    props: true,
    meta: { permission: 'sales.view', title: 'pos.invoice' },
  },
]
