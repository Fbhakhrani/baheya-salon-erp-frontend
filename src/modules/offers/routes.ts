import type { RouteRecordRaw } from 'vue-router'

/** offers pages inside the app layout. */
export const offersRoutes: RouteRecordRaw[] = [
  { path: 'offers', name: 'offers', redirect: { name: 'offers.packages' } },
  {
    path: 'offers/packages',
    name: 'offers.packages',
    component: () => import('@/modules/offers/views/PackageListView.vue'),
    meta: { permission: 'sales.view', title: 'offers.packages', section: 'nav.offers' },
  },
  {
    path: 'offers/packages/new',
    name: 'offers.packages.create',
    component: () => import('@/modules/offers/views/PackageFormView.vue'),
    meta: { permission: 'offers.manage', title: 'offers.new_package', section: 'nav.offers' },
  },
  {
    path: 'offers/packages/:id',
    name: 'offers.packages.edit',
    component: () => import('@/modules/offers/views/PackageFormView.vue'),
    props: true,
    meta: { chatter: 'package', permission: 'sales.view', title: 'offers.package', section: 'nav.offers' },
  },
  {
    path: 'offers/deals',
    name: 'offers.deals',
    component: () => import('@/modules/offers/views/DealListView.vue'),
    meta: { permission: 'sales.view', title: 'offers.deals', section: 'nav.offers' },
  },
  {
    path: 'offers/deals/new',
    name: 'offers.deals.create',
    component: () => import('@/modules/offers/views/DealFormView.vue'),
    meta: { permission: 'offers.manage', title: 'offers.new_deal', section: 'nav.offers' },
  },
  {
    path: 'offers/deals/:id',
    name: 'offers.deals.edit',
    component: () => import('@/modules/offers/views/DealFormView.vue'),
    props: true,
    meta: { chatter: 'deal', permission: 'sales.view', title: 'offers.deal', section: 'nav.offers' },
  },
  {
    path: 'offers/vouchers',
    name: 'offers.vouchers',
    component: () => import('@/modules/offers/views/VoucherListView.vue'),
    meta: { permission: 'sales.view', title: 'offers.vouchers', section: 'nav.offers' },
  },
  {
    path: 'offers/vouchers/new',
    name: 'offers.vouchers.create',
    component: () => import('@/modules/offers/views/VoucherFormView.vue'),
    meta: { permission: 'offers.manage', title: 'offers.new_voucher', section: 'nav.offers' },
  },
  {
    path: 'offers/vouchers/:id',
    name: 'offers.vouchers.edit',
    component: () => import('@/modules/offers/views/VoucherFormView.vue'),
    props: true,
    meta: { chatter: 'voucher', permission: 'sales.view', title: 'offers.voucher', section: 'nav.offers' },
  },
]
