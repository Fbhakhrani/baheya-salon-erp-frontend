import {
  Boxes,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  CircleUserRound,
  ClipboardCheck,
  Footprints,
  ChartColumn,
  LayoutDashboard,
  ReceiptText,
  Scissors,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Store,
  Tag,
  Users,
  UserCog,
  Wrench,
  type LucideIcon,
} from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'

export interface NavItem {
  key: string
  label: string
  icon: LucideIcon
  to: RouteLocationRaw
  permission?: string | string[]
}

export const navigation: NavItem[] = [
  { key: 'dashboard', label: 'nav.dashboard', icon: LayoutDashboard, to: { name: 'dashboard' } },
  { key: 'pos', label: 'nav.pos', icon: ShoppingCart, to: { name: 'pos' }, permission: 'sales.sell' },
  { key: 'bookings', label: 'nav.bookings', icon: CalendarDays, to: { name: 'bookings' }, permission: 'bookings.view' },
  { key: 'walk_ins', label: 'nav.walk_ins', icon: Footprints, to: { name: 'walk_ins' }, permission: 'bookings.view' },
  { key: 'desk', label: 'nav.desk', icon: ClipboardCheck, to: { name: 'desk' }, permission: 'bookings.view' },
  { key: 'clients', label: 'nav.clients', icon: Users, to: { name: 'clients' }, permission: 'clients.view' },
  { key: 'services', label: 'nav.services', icon: Scissors, to: { name: 'services' }, permission: 'services.view' },
  { key: 'offers', label: 'nav.offers', icon: Tag, to: { name: 'offers' }, permission: 'sales.view' },
  { key: 'staff', label: 'nav.staff', icon: UserCog, to: { name: 'staff' }, permission: 'staff.view' },
  { key: 'people', label: 'nav.people', icon: BriefcaseBusiness, to: { name: 'people' }, permission: 'hr.view' },
  { key: 'my_hr', label: 'nav.my_hr', icon: CircleUserRound, to: { name: 'me' } },
  { key: 'inventory', label: 'nav.inventory', icon: Boxes, to: { name: 'inventory' }, permission: 'inventory.view' },
  { key: 'purchasing', label: 'nav.purchasing', icon: Truck, to: { name: 'purchasing' }, permission: 'purchasing.view' },
  {
    key: 'maintenance',
    label: 'nav.maintenance',
    icon: Wrench,
    to: { name: 'maintenance' },
    permission: ['assets.maintenance', 'assets.maintenance_approve'],
  },
  { key: 'accounting', label: 'nav.accounting', icon: BookOpenCheck, to: { name: 'accounting' }, permission: 'accounting.view' },
  { key: 'reports', label: 'nav.reports', icon: ChartColumn, to: { name: 'reports' }, permission: 'reports.view' },
  { key: 'branches', label: 'nav.branches', icon: Store, to: { name: 'branches' }, permission: 'branches.view' },
  { key: 'zatca', label: 'nav.zatca', icon: ReceiptText, to: { name: 'zatca' }, permission: 'zatca.manage' },
  { key: 'users', label: 'nav.users', icon: ShieldCheck, to: { name: 'users' }, permission: 'users.view' },
  { key: 'settings', label: 'nav.settings', icon: Settings, to: { name: 'settings' }, permission: 'settings.manage' },
]
