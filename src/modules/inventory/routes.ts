import type { RouteRecordRaw } from 'vue-router'

/** inventory pages inside the app layout. */
export const inventoryRoutes: RouteRecordRaw[] = [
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
    path: 'inventory/issues/:id',
    name: 'inventory.issues.show',
    component: () => import('@/modules/inventory/views/IssueView.vue'),
    props: true,
    meta: { permission: 'inventory.view', title: 'issues.issue', section: 'nav.inventory' },
  },
  {
    path: 'inventory/expiry',
    name: 'inventory.expiry',
    component: () => import('@/modules/inventory/views/ExpiryView.vue'),
    meta: { permission: 'inventory.view', title: 'lots.expiry', section: 'nav.inventory' },
  },
  {
    path: 'inventory/lots/:id',
    name: 'inventory.lots.show',
    component: () => import('@/modules/inventory/views/LotView.vue'),
    props: true,
    meta: { permission: 'inventory.view', title: 'lots.lot', section: 'nav.inventory' },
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
]

/** inventory pages printed on their own, without the app layout. */
export const inventoryPrintRoutes: RouteRecordRaw[] = [
  {
    path: '/print/custody/:id',
    name: 'print.custody',
    component: () => import('@/modules/inventory/views/CustodyPrintView.vue'),
    props: true,
    meta: { title: 'custody.receipt' },
  },
]
