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
    /** The record's chatter (history, notes, activities) is shown under the page. */
    chatter?: string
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
    path: '/print/payslips/:run/:id',
    name: 'print.payslip',
    component: () => import('@/modules/people/views/PayslipPrintView.vue'),
    props: true,
    meta: { permission: 'payroll.view', title: 'hr.payslip' },
  },
  {
    path: '/print/my-payslips/:id',
    name: 'print.my-payslip',
    component: () => import('@/modules/people/views/PayslipPrintView.vue'),
    props: true,
    meta: { title: 'hr.payslip' },
  },
  {
    path: '/print/custody/:id',
    name: 'print.custody',
    component: () => import('@/modules/inventory/views/CustodyPrintView.vue'),
    props: true,
    meta: { title: 'custody.receipt' },
  },
  {
    path: '/print/letters/:id',
    name: 'print.letter',
    component: () => import('@/modules/people/views/LetterPrintView.vue'),
    props: true,
    meta: { permission: 'hr.view', title: 'hr.letter' },
  },
  {
    path: '/print/settlements/:id',
    name: 'print.settlement',
    component: () => import('@/modules/people/views/SettlementPrintView.vue'),
    props: true,
    meta: { permission: 'hr.separations', title: 'hr.end_of_service' },
  },
  {
    path: '/print/my-letters/:id',
    name: 'print.my-letter',
    component: () => import('@/modules/people/views/LetterPrintView.vue'),
    props: (route) => ({ id: route.params.id, mine: true }),
    meta: { title: 'hr.letter' },
  },
  {
    path: '/print/penalties/:id',
    name: 'print.penalty',
    component: () => import('@/modules/people/views/PenaltyPrintView.vue'),
    props: true,
    meta: { permission: 'hr.disciplinary', title: 'hr.discipline.notice_title' },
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
        path: 'activities',
        name: 'activities',
        component: () => import('@/modules/chatter/ActivitiesView.vue'),
        meta: { title: 'chatter.my_activities' },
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
        meta: { chatter: 'client', permission: 'clients.view', title: 'clients.profile', section: 'nav.clients' },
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
        meta: { chatter: 'service', permission: 'services.view', title: 'services.edit', section: 'nav.services' },
      },
      {
        path: 'staff',
        name: 'staff',
        component: () => import('@/modules/staff/views/StaffListView.vue'),
        meta: { permission: 'staff.view', title: 'staff.title', section: 'nav.staff' },
      },
      {
        path: 'staff/shifts',
        name: 'staff.shifts',
        component: () => import('@/modules/staff/views/ShiftsView.vue'),
        meta: { permission: 'staff.view', title: 'staff_shifts.title', section: 'nav.staff' },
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
        meta: { chatter: 'staff', permission: 'staff.view', title: 'staff.edit', section: 'nav.staff' },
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
        path: 'accounting',
        name: 'accounting',
        component: () => import('@/modules/accounting/views/OverviewView.vue'),
        meta: { permission: 'accounting.view', title: 'accounting.tabs.overview', section: 'nav.accounting' },
      },
      {
        path: 'accounting/journals',
        name: 'accounting.journals',
        component: () => import('@/modules/accounting/views/JournalListView.vue'),
        meta: { permission: 'accounting.view', title: 'accounting.tabs.journals', section: 'nav.accounting' },
      },
      {
        path: 'accounting/journals/new',
        name: 'accounting.journal.create',
        component: () => import('@/modules/accounting/views/JournalFormView.vue'),
        meta: { permission: 'accounting.manage', title: 'accounting.journals.new', section: 'nav.accounting' },
      },
      {
        path: 'accounting/journals/:id',
        name: 'accounting.journal',
        component: () => import('@/modules/accounting/views/JournalView.vue'),
        props: true,
        meta: { chatter: 'journal', permission: 'accounting.view', title: 'accounting.journals.entry', section: 'nav.accounting' },
      },
      {
        path: 'accounting/bills',
        name: 'accounting.bills',
        component: () => import('@/modules/accounting/views/BillListView.vue'),
        meta: { permission: 'accounting.view', title: 'accounting.tabs.bills', section: 'nav.accounting' },
      },
      {
        path: 'accounting/bills/new',
        name: 'accounting.bill.create',
        component: () => import('@/modules/accounting/views/BillView.vue'),
        meta: { permission: 'accounting.manage', title: 'accounting.bills.new', section: 'nav.accounting' },
      },
      {
        path: 'accounting/bills/:id',
        name: 'accounting.bill',
        component: () => import('@/modules/accounting/views/BillView.vue'),
        props: true,
        meta: { chatter: 'bill', permission: 'accounting.view', title: 'accounting.bills.bill', section: 'nav.accounting' },
      },
      {
        path: 'accounting/suppliers',
        name: 'accounting.suppliers',
        component: () => import('@/modules/accounting/views/SuppliersView.vue'),
        meta: { permission: 'accounting.view', title: 'accounting.tabs.suppliers', section: 'nav.accounting' },
      },
      {
        path: 'accounting/accounts',
        name: 'accounting.accounts',
        component: () => import('@/modules/accounting/views/AccountsView.vue'),
        meta: { permission: 'accounting.view', title: 'accounting.tabs.accounts', section: 'nav.accounting' },
      },
      {
        path: 'accounting/reports',
        name: 'accounting.reports',
        component: () => import('@/modules/accounting/views/AccountingReportsView.vue'),
        meta: { permission: 'accounting.view', title: 'accounting.tabs.reports', section: 'nav.accounting' },
      },
      {
        path: 'accounting/settings',
        name: 'accounting.settings',
        component: () => import('@/modules/accounting/views/AccountingSettingsView.vue'),
        meta: { permission: 'accounting.close', title: 'accounting.tabs.settings', section: 'nav.accounting' },
      },
      {
        path: 'reports',
        name: 'reports',
        component: () => import('@/modules/reports/ReportsView.vue'),
        meta: { permission: 'reports.view', title: 'reports.title', section: 'nav.reports' },
      },
      {
        path: 'reports/daily',
        name: 'reports.daily',
        component: () => import('@/modules/reports/daily/DailySummaryListView.vue'),
        meta: { permission: 'reports.view', title: 'daily.title', section: 'nav.reports' },
      },
      {
        path: 'reports/daily/:id',
        name: 'reports.daily.show',
        component: () => import('@/modules/reports/daily/DailySummaryView.vue'),
        props: true,
        meta: { permission: 'reports.view', title: 'daily.title', section: 'nav.reports' },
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
      {
        path: 'users',
        name: 'users',
        component: () => import('@/modules/users/views/UserListView.vue'),
        meta: { permission: 'users.view', title: 'users.title', section: 'nav.users' },
      },
      {
        path: 'users/new',
        name: 'users.create',
        component: () => import('@/modules/users/views/UserFormView.vue'),
        meta: { permission: 'users.manage', title: 'users.new_user', section: 'nav.users' },
      },
      {
        path: 'users/:id',
        name: 'users.edit',
        component: () => import('@/modules/users/views/UserFormView.vue'),
        props: true,
        meta: { chatter: 'user', permission: 'users.view', title: 'users.user', section: 'nav.users' },
      },
      {
        path: 'roles',
        name: 'roles',
        component: () => import('@/modules/users/views/RoleListView.vue'),
        meta: { permission: 'users.view', title: 'users.roles', section: 'nav.users' },
      },
      {
        path: 'roles/new',
        name: 'roles.create',
        component: () => import('@/modules/users/views/RoleFormView.vue'),
        meta: { permission: 'roles.manage', title: 'users.new_role', section: 'nav.users' },
      },
      {
        path: 'roles/:id',
        name: 'roles.edit',
        component: () => import('@/modules/users/views/RoleFormView.vue'),
        props: true,
        meta: { chatter: 'role', permission: 'roles.manage', title: 'users.role', section: 'nav.users' },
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
        path: 'desk',
        name: 'desk',
        component: () => import('@/modules/bookings/views/SupervisorDeskView.vue'),
        meta: { permission: 'bookings.view', title: 'desk.title', section: 'nav.desk' },
      },
      { path: 'bookings/desk', redirect: { name: 'desk' } },
      {
        path: 'bookings/all',
        name: 'bookings.list',
        component: () => import('@/modules/bookings/views/AppointmentListView.vue'),
        meta: { permission: 'bookings.view', title: 'bookings.all', section: 'nav.bookings' },
      },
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
        meta: { chatter: 'product', permission: 'inventory.view', title: 'inventory.product', section: 'nav.inventory' },
      },
      {
        path: 'inventory/issues',
        name: 'inventory.issues',
        component: () => import('@/modules/inventory/views/MaterialIssuesView.vue'),
        meta: { permission: 'inventory.view', title: 'issues.tab', section: 'nav.inventory' },
      },
      {
        path: 'inventory/custody',
        name: 'inventory.custody',
        component: () => import('@/modules/inventory/views/CustodyView.vue'),
        meta: { permission: 'inventory.view', title: 'custody.tab', section: 'nav.inventory' },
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
        meta: { chatter: 'stock_document', permission: 'inventory.view', title: 'inventory.operations', section: 'nav.inventory' },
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
      {
        path: 'branches/new',
        name: 'branches.create',
        component: () => import('@/modules/branches/views/BranchFormView.vue'),
        meta: { permission: 'branches.manage', title: 'branches.new', section: 'nav.settings' },
      },
      {
        path: 'branches/:id',
        name: 'branches.edit',
        component: () => import('@/modules/branches/views/BranchFormView.vue'),
        props: true,
        meta: { chatter: 'branch', permission: 'branches.view', title: 'branches.edit', section: 'nav.settings' },
      },
      { path: 'people', name: 'people', redirect: { name: 'people.dashboard' } },
      {
        path: 'people/overview',
        name: 'people.dashboard',
        component: () => import('@/modules/people/views/HrDashboardView.vue'),
        meta: { permission: 'hr.view', title: 'hr.title', section: 'nav.people' },
      },
      {
        path: 'people/employees',
        name: 'people.employees',
        component: () => import('@/modules/people/views/EmployeeListView.vue'),
        meta: { permission: 'hr.view', title: 'hr.tabs.employees', section: 'nav.people' },
      },
      {
        path: 'people/employees/new',
        name: 'people.employees.create',
        component: () => import('@/modules/people/views/EmployeeFormView.vue'),
        meta: { permission: 'hr.manage', title: 'hr.new_employee', section: 'nav.people' },
      },
      {
        path: 'people/employees/:id',
        name: 'people.employee',
        component: () => import('@/modules/people/views/EmployeeView.vue'),
        props: true,
        meta: { chatter: 'employee', permission: 'hr.view', title: 'hr.employee', section: 'nav.people' },
      },
      {
        path: 'people/employees/:id/edit',
        name: 'people.employees.edit',
        component: () => import('@/modules/people/views/EmployeeFormView.vue'),
        props: true,
        meta: { permission: 'hr.manage', title: 'hr.edit_employee', section: 'nav.people' },
      },
      {
        path: 'people/settlements',
        name: 'people.settlements',
        component: () => import('@/modules/people/views/SettlementListView.vue'),
        meta: { permission: 'hr.separations', title: 'hr.tabs.settlements', section: 'nav.people' },
      },
      {
        path: 'people/settlements/:id',
        name: 'people.settlement',
        component: () => import('@/modules/people/views/SettlementView.vue'),
        props: true,
        meta: { chatter: 'separation', permission: 'hr.separations', title: 'hr.end_of_service', section: 'nav.people' },
      },
      {
        path: 'people/letters',
        name: 'people.letters',
        component: () => import('@/modules/people/views/LetterListView.vue'),
        meta: { permission: 'hr.view', title: 'hr.tabs.letters', section: 'nav.people' },
      },
      {
        path: 'people/setup',
        name: 'people.setup',
        component: () => import('@/modules/people/views/SetupView.vue'),
        meta: { permission: 'hr.manage', title: 'hr.tabs.setup', section: 'nav.people' },
      },
      {
        path: 'people/attendance',
        name: 'people.attendance',
        component: () => import('@/modules/people/views/AttendanceView.vue'),
        meta: { permission: 'attendance.view', title: 'hr.tabs.attendance', section: 'nav.people' },
      },
      {
        path: 'people/leave',
        name: 'people.leave',
        component: () => import('@/modules/people/views/LeaveView.vue'),
        meta: { permission: 'leave.approve', title: 'hr.tabs.leave', section: 'nav.people' },
      },
      {
        path: 'people/payroll',
        name: 'people.payroll',
        component: () => import('@/modules/people/views/PayrollView.vue'),
        meta: { permission: 'payroll.view', title: 'hr.tabs.payroll', section: 'nav.people' },
      },
      {
        path: 'people/payroll/:id',
        name: 'people.payroll.run',
        component: () => import('@/modules/people/views/PayrollRunView.vue'),
        props: true,
        meta: { chatter: 'payroll_run', permission: 'payroll.view', title: 'hr.payroll', section: 'nav.people' },
      },
      {
        path: 'people/loans',
        name: 'people.loans',
        component: () => import('@/modules/people/views/LoansView.vue'),
        meta: { permission: 'payroll.view', title: 'hr.tabs.loans', section: 'nav.people' },
      },
      {
        path: 'people/onboarding',
        name: 'people.onboarding',
        component: () => import('@/modules/people/views/OnboardingView.vue'),
        meta: { permission: 'hr.view', title: 'hr.tabs.onboarding', section: 'nav.people' },
      },
      {
        path: 'people/disciplinary',
        name: 'people.disciplinary',
        component: () => import('@/modules/people/views/DisciplinaryView.vue'),
        meta: { permission: 'hr.disciplinary', title: 'hr.tabs.disciplinary', section: 'nav.people' },
      },
      {
        path: 'people/requests',
        name: 'people.requests',
        component: () => import('@/modules/people/views/RequestsView.vue'),
        meta: { permission: 'hr.view', title: 'hr.tabs.requests', section: 'nav.people' },
      },
      {
        path: 'people/settlements/:id/exit-interview',
        name: 'people.exit-interview',
        component: () => import('@/modules/people/views/ExitInterviewView.vue'),
        props: true,
        meta: { permission: 'hr.separations', title: 'hr.exit.title', section: 'nav.people' },
      },
      {
        path: 'me/exit-interview',
        name: 'me.exit-interview',
        component: () => import('@/modules/people/views/MyExitInterviewView.vue'),
        meta: { title: 'hr.exit.title', section: 'nav.my_hr' },
      },
      {
        path: 'me',
        name: 'me',
        component: () => import('@/modules/people/views/MyHrView.vue'),
        meta: { title: 'hr.me.title', section: 'nav.my_hr' },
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
