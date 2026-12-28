<script setup lang="ts">
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'

/** Sections of People (HR). */
const tabs: ModuleTab[] = [
  { name: 'people.dashboard', label: 'hr.tabs.overview', permission: 'hr.view' },
  { name: 'people.employees', label: 'hr.tabs.employees', permission: 'hr.view' },
  { name: 'people.onboarding', label: 'hr.tabs.onboarding', permission: 'hr.view' },
  { name: 'people.attendance', label: 'hr.tabs.attendance', permission: 'attendance.view' },
  { name: 'people.leave', label: 'hr.tabs.leave', permission: 'leave.approve' },
  { name: 'people.payroll', label: 'hr.tabs.payroll', permission: 'payroll.view' },
  { name: 'people.loans', label: 'hr.tabs.loans', permission: 'payroll.view' },
  { name: 'people.disciplinary', label: 'hr.tabs.disciplinary', permission: 'hr.disciplinary' },
  { name: 'people.requests', label: 'hr.tabs.requests', permission: 'hr.view' },
  { name: 'people.letters', label: 'hr.tabs.letters', permission: 'hr.view' },
  { name: 'people.settlements', label: 'hr.tabs.settlements', permission: 'hr.separations', inner: ['people.exit-interview'] },
  { name: 'people.setup', label: 'hr.tabs.setup', permission: 'hr.manage' },
]
</script>

<template>
  <ModuleTabs :tabs="tabs" label="nav.people" />
</template>
