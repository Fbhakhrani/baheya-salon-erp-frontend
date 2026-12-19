import type { RouteRecordRaw } from 'vue-router'

/** bookings pages inside the app layout. */
export const bookingsRoutes: RouteRecordRaw[] = [
  { path: 'bookings', name: 'bookings', redirect: { name: 'bookings.calendar' } },
  {
    path: 'bookings/calendar',
    name: 'bookings.calendar',
    component: () => import('@/modules/bookings/views/CalendarView.vue'),
    meta: { permission: 'bookings.view', title: 'bookings.calendar', section: 'nav.bookings' },
  },
  {
    path: 'bookings/queue',
    name: 'bookings.queue',
    component: () => import('@/modules/bookings/views/QueueView.vue'),
    meta: { permission: 'bookings.view', title: 'bookings.queue', section: 'nav.bookings' },
  },
  {
    path: 'desk',
    name: 'desk',
    component: () => import('@/modules/bookings/views/SupervisorDeskView.vue'),
    meta: { permission: 'bookings.view', title: 'desk.title', section: 'nav.desk' },
  },
  { path: 'bookings/desk', redirect: { name: 'desk' } },
  {
    path: 'bookings/all',
    name: 'bookings.list',
    component: () => import('@/modules/bookings/views/AppointmentListView.vue'),
    meta: { permission: 'bookings.view', title: 'bookings.all', section: 'nav.bookings' },
  },
]
