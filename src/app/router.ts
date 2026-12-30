import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useSession } from '@/modules/auth/session'
import { accountingPrintRoutes, accountingRoutes } from '@/modules/accounting/routes'
import { bookingsRoutes } from '@/modules/bookings/routes'
import { branchesRoutes } from '@/modules/branches/routes'
import { chatterRoutes } from '@/modules/chatter/routes'
import { clientsRoutes } from '@/modules/clients/routes'
import { dashboardRoutes } from '@/modules/dashboard/routes'
import { inventoryRoutes, inventoryPrintRoutes } from '@/modules/inventory/routes'
import { offersRoutes } from '@/modules/offers/routes'
import { peopleRoutes, peoplePrintRoutes } from '@/modules/people/routes'
import { posRoutes, posPrintRoutes } from '@/modules/pos/routes'
import { purchasingRoutes } from '@/modules/purchasing/routes'
import { reportsRoutes } from '@/modules/reports/routes'
import { servicesRoutes } from '@/modules/services/routes'
import { settingsRoutes } from '@/modules/settings/routes'
import { staffRoutes } from '@/modules/staff/routes'
import { usersRoutes } from '@/modules/users/routes'
import { zatcaRoutes } from '@/modules/zatca/routes'

declare module 'vue-router' {
  interface RouteMeta {
    /** Page is reachable without signing in. */
    public?: boolean
    /** Signed-in users are sent to their home page instead (login). */
    guestOnly?: boolean
    /** Permission key required to open the page. */
    permission?: string | string[]
    /** Only the owner opens this page. */
    owner?: boolean
    /** Translation key for the page title and breadcrumb. */
    title?: string
    /** Translation key of the section shown in the breadcrumb. */
    section?: string
    /** The record's chatter (history, notes, activities) is shown under the page. */
    chatter?: string
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: () => import('@/layouts/AuthLayout.vue'),
    children: [
      {
        path: '',
        name: 'login',
        component: () => import('@/modules/auth/views/LoginView.vue'),
        meta: { public: true, guestOnly: true, title: 'auth.sign_in' },
      },
    ],
  },
  ...posPrintRoutes,
  ...peoplePrintRoutes,
  ...inventoryPrintRoutes,
  ...accountingPrintRoutes,
  {
    path: '/',
    name: 'app',
    component: () => import('@/layouts/AppLayout.vue'),
    children: [
      ...dashboardRoutes,
      ...chatterRoutes,
      ...clientsRoutes,
      ...servicesRoutes,
      ...staffRoutes,
      ...posRoutes,
      ...accountingRoutes,
      ...reportsRoutes,
      ...offersRoutes,
      ...usersRoutes,
      ...bookingsRoutes,
      ...purchasingRoutes,
      ...inventoryRoutes,
      ...settingsRoutes,
      ...zatcaRoutes,
      ...branchesRoutes,
      ...peopleRoutes,
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/layouts/NotFoundView.vue'), meta: { public: true } },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const session = useSession()
  await session.restore()

  const home = { name: 'dashboard' }

  if (to.meta.guestOnly && session.isAuthenticated) return home
  if (to.meta.public) return true
  if (!session.isAuthenticated) return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} }

  if (to.meta.permission && !session.canAny(to.meta.permission)) return home
  if (to.meta.owner && !session.user?.is_owner) return home

  return true
})
