<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSession } from '@/modules/auth/session'

const { t } = useI18n()
const session = useSession()

const all = [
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
  { name: 'people.settlements', label: 'hr.tabs.settlements', permission: 'hr.separations' },
  { name: 'people.setup', label: 'hr.tabs.setup', permission: 'hr.manage' },
]
const tabs = computed(() => all.filter((tab) => session.can(tab.permission)))
</script>

<template>
  <nav class="mb-5 flex gap-1 overflow-x-auto border-b border-line print:hidden" :aria-label="t('nav.people')">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm whitespace-nowrap text-muted hover:text-ink"
      active-class="!border-primary font-medium !text-ink"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
