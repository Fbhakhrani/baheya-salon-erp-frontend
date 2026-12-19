import type { RouteRecordRaw } from 'vue-router'

/** staff pages inside the app layout. */
export const staffRoutes: RouteRecordRaw[] = [
  {
    path: 'staff',
    name: 'staff',
    component: () => import('@/modules/staff/views/StaffListView.vue'),
    meta: { permission: 'staff.view', title: 'staff.title', section: 'nav.staff' },
  },
  {
    path: 'staff/shifts',
    name: 'staff.shifts',
    component: () => import('@/modules/staff/views/ShiftsView.vue'),
    meta: { permission: 'staff.view', title: 'staff_shifts.title', section: 'nav.staff' },
  },
  {
    path: 'staff/new',
    name: 'staff.create',
    component: () => import('@/modules/staff/views/StaffFormView.vue'),
    meta: { permission: 'staff.manage', title: 'staff.new', section: 'nav.staff' },
  },
  {
    path: 'staff/:id',
    name: 'staff.edit',
    component: () => import('@/modules/staff/views/StaffFormView.vue'),
    props: true,
    meta: { chatter: 'staff', permission: 'staff.view', title: 'staff.edit', section: 'nav.staff' },
  },
]
