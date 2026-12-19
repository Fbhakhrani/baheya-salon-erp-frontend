import type { RouteRecordRaw } from 'vue-router'

/** people pages inside the app layout. */
export const peopleRoutes: RouteRecordRaw[] = [
  { path: 'people', name: 'people', redirect: { name: 'people.dashboard' } },
  {
    path: 'people/overview',
    name: 'people.dashboard',
    component: () => import('@/modules/people/views/HrDashboardView.vue'),
    meta: { permission: 'hr.view', title: 'hr.title', section: 'nav.people' },
  },
  {
    path: 'people/employees',
    name: 'people.employees',
    component: () => import('@/modules/people/views/EmployeeListView.vue'),
    meta: { permission: 'hr.view', title: 'hr.tabs.employees', section: 'nav.people' },
  },
  {
    path: 'people/employees/new',
    name: 'people.employees.create',
    component: () => import('@/modules/people/views/EmployeeFormView.vue'),
    meta: { permission: 'hr.manage', title: 'hr.new_employee', section: 'nav.people' },
  },
  {
    path: 'people/employees/:id',
    name: 'people.employee',
    component: () => import('@/modules/people/views/EmployeeView.vue'),
    props: true,
    meta: { chatter: 'employee', permission: 'hr.view', title: 'hr.employee', section: 'nav.people' },
  },
  {
    path: 'people/employees/:id/edit',
    name: 'people.employees.edit',
    component: () => import('@/modules/people/views/EmployeeFormView.vue'),
    props: true,
    meta: { permission: 'hr.manage', title: 'hr.edit_employee', section: 'nav.people' },
  },
  {
    path: 'people/settlements',
    name: 'people.settlements',
    component: () => import('@/modules/people/views/SettlementListView.vue'),
    meta: { permission: 'hr.separations', title: 'hr.tabs.settlements', section: 'nav.people' },
  },
  {
    path: 'people/settlements/:id',
    name: 'people.settlement',
    component: () => import('@/modules/people/views/SettlementView.vue'),
    props: true,
    meta: { chatter: 'separation', permission: 'hr.separations', title: 'hr.end_of_service', section: 'nav.people' },
  },
  {
    path: 'people/letters',
    name: 'people.letters',
    component: () => import('@/modules/people/views/LetterListView.vue'),
    meta: { permission: 'hr.view', title: 'hr.tabs.letters', section: 'nav.people' },
  },
  {
    path: 'people/setup',
    name: 'people.setup',
    component: () => import('@/modules/people/views/SetupView.vue'),
    meta: { permission: 'hr.manage', title: 'hr.tabs.setup', section: 'nav.people' },
  },
  {
    path: 'people/attendance',
    name: 'people.attendance',
    component: () => import('@/modules/people/views/AttendanceView.vue'),
    meta: { permission: 'attendance.view', title: 'hr.tabs.attendance', section: 'nav.people' },
  },
  {
    path: 'people/leave',
    name: 'people.leave',
    component: () => import('@/modules/people/views/LeaveView.vue'),
    meta: { permission: 'leave.approve', title: 'hr.tabs.leave', section: 'nav.people' },
  },
  {
    path: 'people/payroll',
    name: 'people.payroll',
    component: () => import('@/modules/people/views/PayrollView.vue'),
    meta: { permission: 'payroll.view', title: 'hr.tabs.payroll', section: 'nav.people' },
  },
  {
    path: 'people/payroll/:id',
    name: 'people.payroll.run',
    component: () => import('@/modules/people/views/PayrollRunView.vue'),
    props: true,
    meta: { chatter: 'payroll_run', permission: 'payroll.view', title: 'hr.payroll', section: 'nav.people' },
  },
  {
    path: 'people/loans',
    name: 'people.loans',
    component: () => import('@/modules/people/views/LoansView.vue'),
    meta: { permission: 'payroll.view', title: 'hr.tabs.loans', section: 'nav.people' },
  },
  {
    path: 'people/onboarding',
    name: 'people.onboarding',
    component: () => import('@/modules/people/views/OnboardingView.vue'),
    meta: { permission: 'hr.view', title: 'hr.tabs.onboarding', section: 'nav.people' },
  },
  {
    path: 'people/disciplinary',
    name: 'people.disciplinary',
    component: () => import('@/modules/people/views/DisciplinaryView.vue'),
    meta: { permission: 'hr.disciplinary', title: 'hr.tabs.disciplinary', section: 'nav.people' },
  },
  {
    path: 'people/requests',
    name: 'people.requests',
    component: () => import('@/modules/people/views/RequestsView.vue'),
    meta: { permission: 'hr.view', title: 'hr.tabs.requests', section: 'nav.people' },
  },
  {
    path: 'people/settlements/:id/exit-interview',
    name: 'people.exit-interview',
    component: () => import('@/modules/people/views/ExitInterviewView.vue'),
    props: true,
    meta: { permission: 'hr.separations', title: 'hr.exit.title', section: 'nav.people' },
  },
  {
    path: 'me/exit-interview',
    name: 'me.exit-interview',
    component: () => import('@/modules/people/views/MyExitInterviewView.vue'),
    meta: { title: 'hr.exit.title', section: 'nav.my_hr' },
  },
  {
    path: 'me',
    name: 'me',
    component: () => import('@/modules/people/views/MyHrView.vue'),
    meta: { title: 'hr.me.title', section: 'nav.my_hr' },
  },
]

/** people pages printed on their own, without the app layout. */
export const peoplePrintRoutes: RouteRecordRaw[] = [
  {
    path: '/print/payslips/:run/:id',
    name: 'print.payslip',
    component: () => import('@/modules/people/views/PayslipPrintView.vue'),
    props: true,
    meta: { permission: 'payroll.view', title: 'hr.payslip' },
  },
  {
    path: '/print/my-payslips/:id',
    name: 'print.my-payslip',
    component: () => import('@/modules/people/views/PayslipPrintView.vue'),
    props: true,
    meta: { title: 'hr.payslip' },
  },
  {
    path: '/print/letters/:id',
    name: 'print.letter',
    component: () => import('@/modules/people/views/LetterPrintView.vue'),
    props: true,
    meta: { permission: 'hr.view', title: 'hr.letter' },
  },
  {
    path: '/print/settlements/:id',
    name: 'print.settlement',
    component: () => import('@/modules/people/views/SettlementPrintView.vue'),
    props: true,
    meta: { permission: 'hr.separations', title: 'hr.end_of_service' },
  },
  {
    path: '/print/my-letters/:id',
    name: 'print.my-letter',
    component: () => import('@/modules/people/views/LetterPrintView.vue'),
    props: (route) => ({ id: route.params.id, mine: true }),
    meta: { title: 'hr.letter' },
  },
  {
    path: '/print/penalties/:id',
    name: 'print.penalty',
    component: () => import('@/modules/people/views/PenaltyPrintView.vue'),
    props: true,
    meta: { permission: 'hr.disciplinary', title: 'hr.discipline.notice_title' },
  },
]
