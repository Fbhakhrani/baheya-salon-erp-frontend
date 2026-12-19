import type { RouteRecordRaw } from 'vue-router'

/** users pages inside the app layout. */
export const usersRoutes: RouteRecordRaw[] = [
  {
    path: 'users',
    name: 'users',
    component: () => import('@/modules/users/views/UserListView.vue'),
    meta: { permission: 'users.view', title: 'users.title', section: 'nav.users' },
  },
  {
    path: 'users/new',
    name: 'users.create',
    component: () => import('@/modules/users/views/UserFormView.vue'),
    meta: { permission: 'users.manage', title: 'users.new_user', section: 'nav.users' },
  },
  {
    path: 'users/:id',
    name: 'users.edit',
    component: () => import('@/modules/users/views/UserFormView.vue'),
    props: true,
    meta: { chatter: 'user', permission: 'users.view', title: 'users.user', section: 'nav.users' },
  },
  {
    path: 'roles',
    name: 'roles',
    component: () => import('@/modules/users/views/RoleListView.vue'),
    meta: { permission: 'users.view', title: 'users.roles', section: 'nav.users' },
  },
  {
    path: 'roles/new',
    name: 'roles.create',
    component: () => import('@/modules/users/views/RoleFormView.vue'),
    meta: { permission: 'roles.manage', title: 'users.new_role', section: 'nav.users' },
  },
  {
    path: 'roles/:id',
    name: 'roles.edit',
    component: () => import('@/modules/users/views/RoleFormView.vue'),
    props: true,
    meta: { chatter: 'role', permission: 'roles.manage', title: 'users.role', section: 'nav.users' },
  },
]
