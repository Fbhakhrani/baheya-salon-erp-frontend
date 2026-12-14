import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useSession } from '@/modules/auth/session'

declare module 'vue-router' {
  interface RouteMeta {
    /** Page is reachable without signing in. */
    public?: boolean
    /** Signed-in users are sent to their home page instead (login). */
    guestOnly?: boolean
    /** Permission key required to open the page. */
    permission?: string
    /** Translation key for the page title and breadcrumb. */
    title?: string
    /** Translation key of the section shown in the breadcrumb. */
    section?: string
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: () => import('@/layouts/AuthLayout.vue'),
    children: [
      {
        path: '',
        name: 'login',
        component: () => import('@/modules/auth/views/LoginView.vue'),
        meta: { public: true, guestOnly: true, title: 'auth.sign_in' },
      },
    ],
  },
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
  {
    path: '/',
    name: 'app',
    component: () => import('@/layouts/AppLayout.vue'),
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/modules/dashboard/views/DashboardView.vue'),
        meta: { title: 'nav.dashboard' },
      },
      {
        path: 'clients',
        name: 'clients',
        component: () => import('@/modules/clients/views/ClientListView.vue'),
        meta: { permission: 'clients.view', title: 'clients.title', section: 'nav.clients' },
      },
      {
        path: 'clients/new',
        name: 'clients.create',
        component: () => import('@/modules/clients/views/ClientFormView.vue'),
        meta: { permission: 'clients.create', title: 'clients.new', section: 'nav.clients' },
      },
      {
        path: 'clients/:id',
        name: 'clients.show',
        component: () => import('@/modules/clients/views/ClientDetailView.vue'),
        props: true,
        meta: { permission: 'clients.view', title: 'clients.profile', section: 'nav.clients' },
      },
      {
        path: 'clients/:id/edit',
        name: 'clients.edit',
        component: () => import('@/modules/clients/views/ClientFormView.vue'),
        props: true,
        meta: { permission: 'clients.update', title: 'clients.edit', section: 'nav.clients' },
      },
      {
        path: 'services',
        name: 'services',
        component: () => import('@/modules/services/views/ServiceListView.vue'),
        meta: { permission: 'services.view', title: 'services.title', section: 'nav.services' },
      },
      {
        path: 'services/new',
        name: 'services.create',
        component: () => import('@/modules/services/views/ServiceFormView.vue'),
        meta: { permission: 'services.manage', title: 'services.new', section: 'nav.services' },
      },
      {
        path: 'services/categories',
        name: 'services.categories',
        component: () => import('@/modules/services/views/CategoryListView.vue'),
        meta: { permission: 'services.view', title: 'categories.title', section: 'nav.services' },
      },
      {
        path: 'services/:id',
        name: 'services.edit',
        component: () => import('@/modules/services/views/ServiceFormView.vue'),
        props: true,
        meta: { permission: 'services.view', title: 'services.edit', section: 'nav.services' },
      },
      {
        path: 'staff',
        name: 'staff',
        component: () => import('@/modules/staff/views/StaffListView.vue'),
        meta: { permission: 'staff.view', title: 'staff.title', section: 'nav.staff' },
      },
      {
        path: 'staff/new',
        name: 'staff.create',
        component: () => import('@/modules/staff/views/StaffFormView.vue'),
        meta: { permission: 'staff.manage', title: 'staff.new', section: 'nav.staff' },
      },
      {
        path: 'staff/:id',
        name: 'staff.edit',
        component: () => import('@/modules/staff/views/StaffFormView.vue'),
        props: true,
        meta: { permission: 'staff.view', title: 'staff.edit', section: 'nav.staff' },
      },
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
        path: 'pos/shifts/:id',
        name: 'shift',
        component: () => import('@/modules/pos/shifts/ShiftView.vue'),
        props: true,
        meta: { permission: 'sales.sell', title: 'shifts.title', section: 'nav.pos' },
      },
      {
        path: 'reports',
        name: 'reports',
        component: () => import('@/modules/reports/ReportsView.vue'),
        meta: { permission: 'reports.view', title: 'reports.title', section: 'nav.reports' },
      },
      {
        path: 'pos/invoices',
        name: 'invoices',
        component: () => import('@/modules/pos/views/InvoiceListView.vue'),
        meta: { permission: 'sales.view', title: 'pos.invoices', section: 'nav.pos' },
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
        meta: { permission: 'sales.view', title: 'gift.title', section: 'nav.pos' },
      },
      {
        path: 'pos/invoices/:id',
        name: 'invoice',
        component: () => import('@/modules/pos/views/InvoiceView.vue'),
        props: true,
        meta: { permission: 'sales.view', title: 'pos.invoice', section: 'nav.pos' },
      },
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
        meta: { permission: 'sales.view', title: 'offers.package', section: 'nav.offers' },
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
        meta: { permission: 'sales.view', title: 'offers.deal', section: 'nav.offers' },
      },
      { path: 'bookings', name: 'bookings', redirect: { name: 'bookings.calendar' } },
      {
        path: 'bookings/calendar',
        name: 'bookings.calendar',
        component: () => import('@/modules/bookings/views/CalendarView.vue'),
        meta: { permission: 'bookings.view', title: 'bookings.calendar', section: 'nav.bookings' },
      },
      {
        path: 'bookings/queue',
        name: 'bookings.queue',
        component: () => import('@/modules/bookings/views/QueueView.vue'),
        meta: { permission: 'bookings.view', title: 'bookings.queue', section: 'nav.bookings' },
      },
      {
        path: 'bookings/all',
        name: 'bookings.list',
        component: () => import('@/modules/bookings/views/AppointmentListView.vue'),
        meta: { permission: 'bookings.view', title: 'bookings.all', section: 'nav.bookings' },
      },
      { path: 'inventory', name: 'inventory', redirect: { name: 'inventory.products' } },
      {
        path: 'inventory/products',
        name: 'inventory.products',
        component: () => import('@/modules/inventory/views/ProductListView.vue'),
        meta: { permission: 'inventory.view', title: 'inventory.products', section: 'nav.inventory' },
      },
      {
        path: 'inventory/products/new',
        name: 'inventory.products.create',
        component: () => import('@/modules/inventory/views/ProductFormView.vue'),
        meta: { permission: 'inventory.manage', title: 'inventory.new_product', section: 'nav.inventory' },
      },
      {
        path: 'inventory/products/:id',
        name: 'inventory.products.edit',
        component: () => import('@/modules/inventory/views/ProductFormView.vue'),
        props: true,
        meta: { permission: 'inventory.view', title: 'inventory.product', section: 'nav.inventory' },
      },
      {
        path: 'inventory/operations',
        name: 'inventory.operations',
        component: () => import('@/modules/inventory/views/StockDocumentListView.vue'),
        meta: { permission: 'inventory.view', title: 'inventory.operations', section: 'nav.inventory' },
      },
      {
        path: 'inventory/operations/new/:type(receipt|adjustment|transfer)',
        name: 'inventory.operations.create',
        component: () => import('@/modules/inventory/views/StockDocumentFormView.vue'),
        props: true,
        meta: { permission: 'inventory.stock', title: 'inventory.operations', section: 'nav.inventory' },
      },
      {
        path: 'inventory/operations/:id',
        name: 'inventory.operations.show',
        component: () => import('@/modules/inventory/views/StockDocumentView.vue'),
        props: true,
        meta: { permission: 'inventory.view', title: 'inventory.operations', section: 'nav.inventory' },
      },
      {
        path: 'inventory/warehouses',
        name: 'inventory.warehouses',
        component: () => import('@/modules/inventory/views/WarehouseListView.vue'),
        meta: { permission: 'inventory.view', title: 'inventory.warehouses', section: 'nav.inventory' },
      },
      {
        path: 'inventory/categories',
        name: 'inventory.categories',
        component: () => import('@/modules/inventory/views/ProductCategoryListView.vue'),
        meta: { permission: 'inventory.view', title: 'inventory.categories', section: 'nav.inventory' },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('@/modules/settings/views/SettingsView.vue'),
        meta: { permission: 'settings.manage', title: 'settings.title', section: 'nav.settings' },
      },
      {
        path: 'settings/e-invoicing',
        name: 'zatca',
        component: () => import('@/modules/zatca/views/ZatcaView.vue'),
        meta: { permission: 'zatca.manage', title: 'zatca.title', section: 'nav.settings' },
      },
      {
        path: 'branches',
        name: 'branches',
        component: () => import('@/modules/branches/views/BranchListView.vue'),
        meta: { permission: 'branches.view', title: 'branches.title', section: 'nav.settings' },
      },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/layouts/NotFoundView.vue'), meta: { public: true } },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const session = useSession()
  await session.restore()

  const home = { name: 'dashboard' }

  if (to.meta.guestOnly && session.isAuthenticated) return home
  if (to.meta.public) return true
  if (!session.isAuthenticated) return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} }

  if (to.meta.permission && !session.can(to.meta.permission)) return home

  return true
})
