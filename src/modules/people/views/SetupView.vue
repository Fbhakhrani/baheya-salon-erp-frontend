<script setup lang="ts">
import { computed, ref } from 'vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useSession } from '@/modules/auth/session'
import PeopleTabs from '../components/PeopleTabs.vue'
import SetupExtras from '../components/SetupExtras.vue'
import SetupDevices from '../components/setup/SetupDevices.vue'
import SetupGosi from '../components/setup/SetupGosi.vue'
import SetupHolidays from '../components/setup/SetupHolidays.vue'
import SetupLeaveTypes from '../components/setup/SetupLeaveTypes.vue'
import SetupOrganisation from '../components/setup/SetupOrganisation.vue'
import SetupSalaryFiles from '../components/setup/SetupSalaryFiles.vue'
import SetupSchedules from '../components/setup/SetupSchedules.vue'
import { usePeople } from '../util'

/** HR setup, one section at a time; each section loads and saves its own records. */
const { t } = usePeople()
const session = useSession()

const sections = computed(() =>
  [
    { key: 'organisation', show: true },
    { key: 'checklists', show: true },
    { key: 'leave_types', show: true },
    { key: 'schedules', show: true },
    { key: 'holidays', show: true },
    { key: 'devices', show: session.can('attendance.manage') },
    { key: 'salary_files', show: true },
    { key: 'gosi', show: true },
    { key: 'policies', show: session.can('settings.manage') },
  ].filter((s) => s.show),
)
const section = ref('organisation')
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.setup')" :subtitle="t('hr.setup_hint')" />
    <PeopleTabs />
    <div class="mb-5 flex flex-wrap gap-2">
      <button
        v-for="s in sections"
        :key="s.key"
        type="button"
        class="rounded-full px-4 py-1.5 text-sm"
        :class="section === s.key ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-surface-muted'"
        @click="section = s.key"
      >
        {{ t(`hr.setup.${s.key}`) }}
      </button>
    </div>

    <SetupOrganisation v-if="section === 'organisation'" />
    <SetupLeaveTypes v-else-if="section === 'leave_types'" />
    <SetupSchedules v-else-if="section === 'schedules'" />
    <SetupHolidays v-else-if="section === 'holidays'" />
    <SetupDevices v-else-if="section === 'devices'" />
    <SetupSalaryFiles v-else-if="section === 'salary_files'" />
    <SetupGosi v-else-if="section === 'gosi'" />

    <SetupExtras v-if="['checklists', 'policies'].includes(section)" :section="section" />
  </div>
</template>
