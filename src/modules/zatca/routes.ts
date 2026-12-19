import type { RouteRecordRaw } from 'vue-router'

/** zatca pages inside the app layout. */
export const zatcaRoutes: RouteRecordRaw[] = [
  {
    path: 'settings/e-invoicing',
    name: 'zatca',
    component: () => import('@/modules/zatca/views/ZatcaView.vue'),
    meta: { permission: 'zatca.manage', title: 'zatca.title', section: 'nav.settings' },
  },
]
