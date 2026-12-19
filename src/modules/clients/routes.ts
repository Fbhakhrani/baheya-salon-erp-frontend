import type { RouteRecordRaw } from 'vue-router'

/** clients pages inside the app layout. */
export const clientsRoutes: RouteRecordRaw[] = [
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
]
