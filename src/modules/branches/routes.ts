import type { RouteRecordRaw } from 'vue-router'

/** branches pages inside the app layout. */
export const branchesRoutes: RouteRecordRaw[] = [
  {
    path: 'branches',
    name: 'branches',
    component: () => import('@/modules/branches/views/BranchListView.vue'),
    meta: { permission: 'branches.view', title: 'branches.title', section: 'nav.settings' },
  },
  {
    path: 'branches/new',
    name: 'branches.create',
    component: () => import('@/modules/branches/views/BranchFormView.vue'),
    meta: { permission: 'branches.manage', title: 'branches.new', section: 'nav.settings' },
  },
  {
    path: 'branches/:id',
    name: 'branches.edit',
    component: () => import('@/modules/branches/views/BranchFormView.vue'),
    props: true,
    meta: { chatter: 'branch', permission: 'branches.view', title: 'branches.edit', section: 'nav.settings' },
  },
]
