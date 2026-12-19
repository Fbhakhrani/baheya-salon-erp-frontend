<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useSession } from '@/modules/auth/session'
import { attendanceApi } from '../../api'
import type { WorkSchedule } from '../../types'
import { useSetupForm } from '../../composables/useSetupForm'
import { usePeople } from '../../util'

/** Work schedules: hours per weekday, breaks, the grace period and the default schedule. */
const { t, name } = usePeople()
const session = useSession()
const { busy, errors, save, remove } = useSetupForm(load)

const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const
const schedules = ref<WorkSchedule[]>([])
const standard = ref<WorkSchedule['days']>({})
const scheduleOpen = ref(false)
type DayRow = { start: string; end: string; break: number; off: boolean }
const schedule = reactive<{
  id: string
  name_en: string
  name_ar: string
  grace_minutes: number
  is_default: boolean
  days: Record<string, DayRow>
}>({
  id: '',
  name_en: '',
  name_ar: '',
  grace_minutes: 15,
  is_default: false,
  days: {},
})
function editSchedule(row?: WorkSchedule): void {
  const source = row?.days ?? standard.value
  Object.assign(schedule, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    grace_minutes: row?.grace_minutes ?? 15,
    is_default: row?.is_default ?? false,
    days: Object.fromEntries(
      DAYS.map((d) => [
        d,
        source[d]
          ? { start: source[d].start, end: source[d].end, break: source[d].break ?? 0, off: false }
          : { start: '09:00', end: '18:00', break: 60, off: true },
      ]),
    ),
  })
  errors.value = {}
  scheduleOpen.value = true
}
const saveSchedule = () => {
  const days = Object.fromEntries(
    DAYS.map((d) => [
      d,
      schedule.days[d]!.off ? null : { start: schedule.days[d]!.start, end: schedule.days[d]!.end, break: Number(schedule.days[d]!.break) },
    ]),
  )
  return save(
    () =>
      attendanceApi.saveSchedule(
        {
          name_en: schedule.name_en,
          name_ar: schedule.name_ar,
          grace_minutes: schedule.grace_minutes,
          is_default: schedule.is_default,
          days,
        },
        schedule.id || undefined,
      ),
    () => (scheduleOpen.value = false),
  )
}
const weekSummary = (days: WorkSchedule['days']) =>
  DAYS.filter((d) => days[d])
    .map((d) => t(`hr.weekdays.${d}`))
    .join('، ')

async function load(): Promise<void> {
  const result = await attendanceApi.schedules()
  schedules.value = result.data
  standard.value = result.standard
}
onMounted(load)
</script>

<template>
  <div>
    <AppCard :title="t('hr.setup.schedules')" :padded="false">
      <template #actions
        ><AppButton v-if="session.can('attendance.manage')" size="sm" :icon="Plus" @click="editSchedule()">{{
          t('hr.add')
        }}</AppButton></template
      >
      <p class="border-b border-line px-5 py-3 text-sm text-muted">{{ t('hr.schedules_hint') }}</p>
      <ul class="divide-y divide-line">
        <li v-for="row in schedules" :key="row.id" class="flex items-center justify-between gap-3 px-5 py-3 text-sm">
          <span>
            <span class="font-medium text-ink">{{ name(row) }}</span>
            <span v-if="row.is_default" class="ms-2 rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">{{ t('hr.default') }}</span>
            <span class="block text-xs text-muted">{{ weekSummary(row.days) }} · {{ t('hr.grace_n', { n: row.grace_minutes }) }}</span>
          </span>
          <span v-if="session.can('attendance.manage')" class="inline-flex gap-1">
            <AppButton size="sm" variant="ghost" @click="editSchedule(row)">{{ t('common.edit') }}</AppButton>
            <AppButton
              v-if="!row.is_default"
              size="sm"
              variant="ghost"
              :icon="Trash2"
              :aria-label="t('common.delete')"
              @click="remove(() => attendanceApi.removeSchedule(row.id))"
            />
          </span>
        </li>
      </ul>
    </AppCard>

    <AppDialog v-model:open="scheduleOpen" :title="t('hr.work_schedule')" size="lg">
      <div class="grid gap-4 sm:grid-cols-3">
        <AppInput v-model="schedule.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="schedule.name_ar" :label="t('hr.name_ar')" dir="rtl" />
        <AppInput v-model.number="schedule.grace_minutes" type="number" min="0" max="120" :label="t('hr.grace_minutes')" />
      </div>
      <table class="mt-4 w-full text-sm">
        <thead>
          <tr class="text-xs text-muted">
            <th class="py-1 text-start">{{ t('hr.day') }}</th>
            <th>{{ t('hr.start') }}</th>
            <th>{{ t('hr.end') }}</th>
            <th>{{ t('hr.break_minutes') }}</th>
            <th>{{ t('hr.day_off') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in DAYS" :key="d">
            <td class="py-1">{{ t(`hr.weekdays.${d}`) }}</td>
            <td>
              <input
                v-model="schedule.days[d]!.start"
                type="time"
                :disabled="schedule.days[d]!.off"
                class="h-9 rounded-lg border border-line px-2"
              />
            </td>
            <td>
              <input
                v-model="schedule.days[d]!.end"
                type="time"
                :disabled="schedule.days[d]!.off"
                class="h-9 rounded-lg border border-line px-2"
              />
            </td>
            <td>
              <input
                v-model.number="schedule.days[d]!.break"
                type="number"
                min="0"
                :disabled="schedule.days[d]!.off"
                class="h-9 w-20 rounded-lg border border-line px-2"
              />
            </td>
            <td class="text-center"><input v-model="schedule.days[d]!.off" type="checkbox" class="size-4 accent-primary" /></td>
          </tr>
        </tbody>
      </table>
      <p v-if="errors.days" class="mt-2 text-xs text-danger">{{ errors.days }}</p>
      <div class="mt-4"><AppCheckbox v-model="schedule.is_default" :label="t('hr.default_schedule')" /></div>
      <p class="mt-3 text-xs text-muted">{{ t('hr.schedule_law') }}</p>
      <template #footer>
        <AppButton @click="scheduleOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveSchedule">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
