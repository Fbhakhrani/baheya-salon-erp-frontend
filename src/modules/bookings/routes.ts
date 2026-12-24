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
    props: { kind: 'booking' },
    meta: { permission: 'bookings.view', title: 'bookings.queue', section: 'nav.bookings' },
  },
  // Walk-ins: their own queue and list, no calendar (they come without a time).
  { path: 'walk-ins', name: 'walk_ins', redirect: { name: 'walk_ins.queue' } },
  {
    path: 'walk-ins/queue',
    name: 'walk_ins.queue',
    component: () => import('@/modules/bookings/views/QueueView.vue'),
    props: { kind: 'walk_in' },
    meta: { permission: 'bookings.view', title: 'walk_ins.queue', section: 'nav.walk_ins' },
  },
  {
    path: 'walk-ins/all',
    name: 'walk_ins.list',
    component: () => import('@/modules/bookings/views/AppointmentListView.vue'),
    props: { kind: 'walk_in' },
    meta: { permission: 'bookings.view', title: 'walk_ins.all', section: 'nav.walk_ins' },
  },
  {
    path: 'desk',
    name: 'desk',
    component: () => import('@/modules/bookings/views/SupervisorDeskView.vue'),
    meta: { permission: 'bookings.view', title: 'desk.title', section: 'nav.desk' },
  },
  { path: 'bookings/desk', redirect: { name: 'desk' } },
  {
    path: 'bookings/capacity',
    name: 'bookings.capacity',
    component: () => import('@/modules/bookings/views/CapacityView.vue'),
    meta: { permission: 'bookings.view', title: 'capacity.board', section: 'nav.bookings' },
  },
  {
    path: 'bookings/all',
    name: 'bookings.list',
    component: () => import('@/modules/bookings/views/AppointmentListView.vue'),
    props: { kind: 'booking' },
    meta: { permission: 'bookings.view', title: 'bookings.all', section: 'nav.bookings' },
  },
]
