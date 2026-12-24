import type { RouteRecordRaw } from 'vue-router'

/** services pages inside the app layout. */
export const servicesRoutes: RouteRecordRaw[] = [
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
    path: 'services/departments',
    name: 'services.departments',
    component: () => import('@/modules/services/views/ServiceDepartmentsView.vue'),
    meta: { permission: 'services.view', title: 'capacity.departments_title', section: 'nav.services' },
  },
  {
    path: 'services/:id',
    name: 'services.edit',
    component: () => import('@/modules/services/views/ServiceFormView.vue'),
    props: true,
    meta: { chatter: 'service', permission: 'services.view', title: 'services.edit', section: 'nav.services' },
  },
]
