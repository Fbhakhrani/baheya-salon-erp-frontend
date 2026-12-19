import type { RouteRecordRaw } from 'vue-router'

/** reports pages inside the app layout. */
export const reportsRoutes: RouteRecordRaw[] = [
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
]
