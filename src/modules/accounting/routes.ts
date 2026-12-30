import type { RouteRecordRaw } from 'vue-router'

/** Who looks after the maintenance of assets: reporting, or approving. */
const MAINTENANCE = ['assets.maintenance', 'assets.maintenance_approve']

/** accounting pages inside the app layout. */
export const accountingRoutes: RouteRecordRaw[] = [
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
    path: 'accounting/transfers',
    name: 'accounting.transfers',
    component: () => import('@/modules/accounting/views/TransfersView.vue'),
    meta: { permission: 'accounting.view', title: 'accounting.tabs.transfers', section: 'nav.accounting' },
  },
  {
    path: 'accounting/bank-statements',
    name: 'accounting.bank_statements',
    component: () => import('@/modules/accounting/views/BankStatementsView.vue'),
    meta: { permission: 'accounting.view', title: 'accounting.tabs.bank', section: 'nav.accounting' },
  },
  {
    path: 'accounting/bank-statements/:id',
    name: 'accounting.bank_statement',
    component: () => import('@/modules/accounting/views/BankStatementView.vue'),
    props: true,
    meta: { permission: 'accounting.view', title: 'accounting.tabs.bank', section: 'nav.accounting' },
  },
  {
    path: 'accounting/branch-settlements',
    name: 'accounting.branch_settlements',
    component: () => import('@/modules/accounting/views/BranchSettlementsView.vue'),
    meta: { permission: 'accounting.view', title: 'accounting.tabs.branch_settlements', section: 'nav.accounting' },
  },
  {
    path: 'accounting/assets',
    name: 'accounting.assets',
    component: () => import('@/modules/accounting/views/AssetsView.vue'),
    meta: { permission: 'accounting.view', title: 'accounting.tabs.assets', section: 'nav.accounting' },
  },
  {
    path: 'maintenance',
    name: 'maintenance',
    component: () => import('@/modules/accounting/views/MaintenanceListView.vue'),
    meta: { permission: MAINTENANCE, title: 'nav.maintenance', section: 'nav.maintenance' },
  },
  {
    path: 'maintenance/:id',
    name: 'maintenance.show',
    component: () => import('@/modules/accounting/views/MaintenanceDetailView.vue'),
    props: true,
    meta: { chatter: 'asset_maintenance', permission: MAINTENANCE, title: 'maintenance.job', section: 'nav.maintenance' },
  },
  {
    path: 'accounting/assets/:id',
    name: 'accounting.assets.show',
    component: () => import('@/modules/accounting/views/AssetDetailView.vue'),
    props: true,
    meta: { permission: 'accounting.view', title: 'accounting.tabs.assets', section: 'nav.accounting' },
  },
  {
    path: 'accounting/currencies',
    name: 'accounting.currencies',
    component: () => import('@/modules/accounting/views/CurrenciesView.vue'),
    meta: { permission: 'accounting.view', title: 'accounting.tabs.currencies', section: 'nav.accounting' },
  },
  {
    path: 'accounting/cost-centers',
    name: 'accounting.cost_centers',
    component: () => import('@/modules/accounting/views/CostCentersView.vue'),
    meta: { permission: 'accounting.view', title: 'accounting.tabs.cost_centers', section: 'nav.accounting' },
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
]

/** accounting pages printed on their own, without the app layout. */
export const accountingPrintRoutes: RouteRecordRaw[] = [
  {
    path: '/print/asset-handover',
    name: 'print.asset-handover',
    component: () => import('@/modules/accounting/views/AssetHandoverPrintView.vue'),
    props: (route) => ({ asset: String(route.query.asset ?? ''), movement: String(route.query.movement ?? '') }),
    meta: { permission: 'accounting.view', title: 'assets.handover.title' },
  },
  {
    path: '/print/asset-labels',
    name: 'print.asset-labels',
    component: () => import('@/modules/accounting/views/AssetLabelsPrintView.vue'),
    props: (route) => ({ ids: String(route.query.ids ?? '') }),
    meta: { permission: 'accounting.view', title: 'assets.labels.print' },
  },
]
