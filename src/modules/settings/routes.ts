import type { RouteRecordRaw } from 'vue-router'

/** settings pages inside the app layout. */
export const settingsRoutes: RouteRecordRaw[] = [
  {
    path: 'settings',
    name: 'settings',
    component: () => import('@/modules/settings/views/SettingsView.vue'),
    meta: { permission: 'settings.manage', title: 'settings.title', section: 'nav.settings' },
  },
  {
    path: 'settings/online-payments',
    name: 'payment_gateways',
    component: () => import('@/modules/settings/views/PaymentGatewaysView.vue'),
    meta: { permission: 'settings.manage', owner: true, title: 'gateways.title', section: 'nav.settings' },
  },
]
