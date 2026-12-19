import type { RouteRecordRaw } from 'vue-router'

/** chatter pages inside the app layout. */
export const chatterRoutes: RouteRecordRaw[] = [
  {
    path: 'activities',
    name: 'activities',
    component: () => import('@/modules/chatter/ActivitiesView.vue'),
    meta: { title: 'chatter.my_activities' },
  },
]
