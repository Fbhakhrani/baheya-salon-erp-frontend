import type { RouteRecordRaw } from 'vue-router'

/** dashboard pages inside the app layout. */
export const dashboardRoutes: RouteRecordRaw[] = [
  {
    path: '',
    name: 'dashboard',
    component: () => import('@/modules/dashboard/views/DashboardView.vue'),
    meta: { title: 'nav.dashboard' },
  },
]
