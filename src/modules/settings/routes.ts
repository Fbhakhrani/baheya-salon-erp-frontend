import type { RouteRecordRaw } from 'vue-router'

/** settings pages inside the app layout. */
export const settingsRoutes: RouteRecordRaw[] = [
  {
    path: 'settings',
    name: 'settings',
    component: () => import('@/modules/settings/views/SettingsView.vue'),
    meta: { permission: 'settings.manage', title: 'settings.title', section: 'nav.settings' },
  },
]
