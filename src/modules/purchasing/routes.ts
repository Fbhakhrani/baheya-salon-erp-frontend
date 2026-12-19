import type { RouteRecordRaw } from 'vue-router'

/** purchasing pages inside the app layout. */
export const purchasingRoutes: RouteRecordRaw[] = [
  { path: 'purchasing', name: 'purchasing', redirect: { name: 'purchasing.orders' } },
  {
    path: 'purchasing/orders',
    name: 'purchasing.orders',
    component: () => import('@/modules/purchasing/views/OrderListView.vue'),
    meta: { permission: 'purchasing.view', title: 'purchasing.tabs.orders', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/orders/new',
    name: 'purchasing.order.create',
    component: () => import('@/modules/purchasing/views/OrderView.vue'),
    meta: { permission: 'purchasing.order', title: 'purchasing.orders.new', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/orders/:id',
    name: 'purchasing.order',
    component: () => import('@/modules/purchasing/views/OrderView.vue'),
    props: true,
    meta: { permission: 'purchasing.view', title: 'purchasing.orders.order', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/receive',
    name: 'purchasing.receive',
    component: () => import('@/modules/purchasing/views/ReceiveView.vue'),
    meta: { permission: 'purchasing.order', title: 'purchasing.receive.title', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/return',
    name: 'purchasing.return',
    component: () => import('@/modules/purchasing/views/ReturnView.vue'),
    meta: { permission: 'purchasing.order', title: 'purchasing.return.title', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/payments',
    name: 'purchasing.payments',
    component: () => import('@/modules/purchasing/views/PaymentListView.vue'),
    meta: { permission: 'purchasing.view', title: 'purchasing.tabs.payments', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/payments/new',
    name: 'purchasing.payment.create',
    component: () => import('@/modules/purchasing/views/PaymentFormView.vue'),
    meta: { permission: 'purchasing.pay', title: 'purchasing.payments.new', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/payments/:id',
    name: 'purchasing.payment',
    component: () => import('@/modules/purchasing/views/PaymentView.vue'),
    props: true,
    meta: { permission: 'purchasing.view', title: 'purchasing.payments.payment', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/payment-requests',
    name: 'purchasing.requests',
    component: () => import('@/modules/purchasing/views/RequestListView.vue'),
    meta: { permission: 'purchasing.view', title: 'purchasing.tabs.requests', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/payment-requests/new',
    name: 'purchasing.request.create',
    component: () => import('@/modules/purchasing/views/RequestFormView.vue'),
    meta: { permission: 'purchasing.request', title: 'purchasing.requests.new', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/payment-requests/:id',
    name: 'purchasing.request',
    component: () => import('@/modules/purchasing/views/RequestView.vue'),
    props: true,
    meta: { permission: 'purchasing.view', title: 'purchasing.requests.request', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/landed-costs',
    name: 'purchasing.landed',
    component: () => import('@/modules/purchasing/views/LandedCostListView.vue'),
    meta: { permission: 'purchasing.view', title: 'purchasing.tabs.landed', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/landed-costs/new',
    name: 'purchasing.landed.create',
    component: () => import('@/modules/purchasing/views/LandedCostFormView.vue'),
    meta: { permission: 'purchasing.pay', title: 'purchasing.landed.new', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/landed-costs/:id',
    name: 'purchasing.landed.show',
    component: () => import('@/modules/purchasing/views/LandedCostView.vue'),
    props: true,
    meta: { permission: 'purchasing.view', title: 'purchasing.landed.cost', section: 'nav.purchasing' },
  },
  {
    path: 'purchasing/supplier-account',
    name: 'purchasing.account',
    component: () => import('@/modules/purchasing/views/SupplierAccountView.vue'),
    meta: { permission: 'purchasing.view', title: 'purchasing.tabs.account', section: 'nav.purchasing' },
  },
]
