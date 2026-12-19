<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { attendanceApi } from '../../api'
import { useSetupForm } from '../../composables/useSetupForm'
import { usePeople } from '../../util'

/** Public holidays of a year, suggested ones to add, and Ramadan's shorter hours. */
const { t, name, day } = usePeople()
const format = useFormat()
const session = useSession()
const { busy, errors, save, remove } = useSetupForm(load)

const year = ref(new Date().getFullYear() + (new Date().getMonth() >= 9 ? 1 : 0))
const holidays = ref<Awaited<ReturnType<typeof attendanceApi.holidays>> | null>(null)
const holidayOpen = ref(false)
const holiday = reactive({ id: '', name_en: '', name_ar: '', starts_on: '', ends_on: '' })
function editHoliday(row?: { id?: string; name_en: string; name_ar: string | null; starts_on: string; ends_on: string }): void {
  Object.assign(holiday, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    starts_on: day(row?.starts_on),
    ends_on: day(row?.ends_on),
  })
  errors.value = {}
  holidayOpen.value = true
}
const saveHoliday = () => {
  const { id, ...values } = holiday
  return save(
    () => attendanceApi.saveHoliday(values, id || undefined),
    () => (holidayOpen.value = false),
  )
}
const addSuggested = (row: { name_en: string; name_ar: string; starts_on: string; ends_on: string }) =>
  save(
    () => attendanceApi.saveHoliday(row),
    () => undefined,
  )
const saveRamadan = () => {
  const r = holidays.value?.ramadan ?? holidays.value?.suggested_ramadan
  if (!r) return
  return save(
    () => attendanceApi.saveRamadan({ starts_on: day(r.starts_on), ends_on: day(r.ends_on), daily_hours: 6 }),
    () => undefined,
  )
}
const ramadanAdded = computed(() => !!holidays.value?.ramadan)
const suggestions = computed(() =>
  (holidays.value?.suggested ?? []).filter((s) => !holidays.value?.data.some((h) => day(h.starts_on) === s.starts_on)),
)

async function load(): Promise<void> {
  holidays.value = await attendanceApi.holidays(year.value)
}
onMounted(load)
watch(year, load)
</script>

<template>
  <div>
    <div class="grid gap-5 lg:grid-cols-3">
      <AppCard class="lg:col-span-2" :title="t('hr.holidays_in', { year })" :padded="false">
        <template #actions>
          <AppInput v-model.number="year" type="number" class="w-24" :aria-label="t('hr.year')" />
          <AppButton v-if="session.can('attendance.manage')" size="sm" :icon="Plus" @click="editHoliday()">{{ t('hr.add') }}</AppButton>
        </template>
        <ul class="divide-y divide-line">
          <li v-for="row in holidays?.data ?? []" :key="row.id" class="flex items-center justify-between px-5 py-3 text-sm">
            <span
              ><span class="font-medium">{{ name(row) }}</span
              ><span class="block text-xs text-muted"
                >{{ format.date(row.starts_on) }} → {{ format.date(row.ends_on) }} · {{ format.hijri(row.starts_on) }}</span
              ></span
            >
            <span v-if="session.can('attendance.manage')" class="inline-flex gap-1">
              <AppButton size="sm" variant="ghost" @click="editHoliday(row)">{{ t('common.edit') }}</AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="remove(() => attendanceApi.removeHoliday(row.id))"
              />
            </span>
          </li>
          <li v-if="!holidays?.data.length" class="px-5 py-4 text-sm text-muted">{{ t('hr.no_holidays') }}</li>
        </ul>
      </AppCard>
      <AppCard :title="t('hr.suggested')">
        <p class="mb-3 text-xs text-muted">{{ t('hr.suggested_hint') }}</p>
        <ul class="space-y-2 text-sm">
          <li v-for="s in suggestions" :key="s.starts_on" class="flex items-center justify-between gap-2">
            <span
              >{{ name(s)
              }}<span class="block text-xs text-muted">{{ format.date(s.starts_on) }} → {{ format.date(s.ends_on) }}</span></span
            >
            <AppButton v-if="session.can('attendance.manage')" size="sm" @click="addSuggested(s)">{{ t('hr.add') }}</AppButton>
          </li>
        </ul>
        <div class="mt-5 border-t border-line pt-4 text-sm">
          <p class="font-medium">{{ t('hr.ramadan_hours_title') }}</p>
          <p v-if="holidays?.ramadan" class="text-muted">
            {{ format.date(holidays.ramadan.starts_on) }} → {{ format.date(holidays.ramadan.ends_on) }} ·
            {{ t('hr.hours_per_day', { n: holidays.ramadan.daily_hours }) }}
          </p>
          <p v-else-if="holidays?.suggested_ramadan" class="text-muted">
            {{ format.date(holidays.suggested_ramadan.starts_on) }} → {{ format.date(holidays.suggested_ramadan.ends_on) }}
          </p>
          <p class="mt-1 text-xs text-muted">{{ t('hr.ramadan_hint') }}</p>
          <AppButton
            v-if="!ramadanAdded && holidays?.suggested_ramadan && session.can('attendance.manage')"
            class="mt-2"
            size="sm"
            @click="saveRamadan"
            >{{ t('hr.set_ramadan') }}</AppButton
          >
        </div>
      </AppCard>
    </div>
    <AppDialog v-model:open="holidayOpen" :title="t('hr.holiday')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="holiday.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="holiday.name_ar" :label="t('hr.name_ar')" dir="rtl" />
        <AppInput v-model="holiday.starts_on" type="date" :label="t('hr.from')" :error="errors.starts_on" required />
        <AppInput v-model="holiday.ends_on" type="date" :label="t('hr.to')" :error="errors.ends_on" required />
      </div>
      <template #footer>
        <AppButton @click="holidayOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveHoliday">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
