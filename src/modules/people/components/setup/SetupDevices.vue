<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { servicesApi } from '@/modules/services/api'
import type { Branch } from '@/types/api'
import { attendanceApi } from '../../api'
import { useSetupForm } from '../../composables/useSetupForm'
import { errorMessage, usePeople } from '../../util'

/** Attendance devices (they push punches to the address shown) and where each branch is, for punching in by phone. */
const { t, name } = usePeople()
const format = useFormat()
const toast = useToast()
const { busy, errors, save, remove } = useSetupForm(load)

const branches = ref<Branch[]>([])
const devices = ref<Awaited<ReturnType<typeof attendanceApi.devices>>>([])
const locations = ref<Awaited<ReturnType<typeof attendanceApi.locations>>>([])
const deviceOpen = ref(false)
const device = reactive({ id: '', name: '', serial_number: '', branch_id: '', is_active: true, allowed_ips: '' })
const refusedIp = ref<string | null>(null)
function editDevice(row?: (typeof devices.value)[number]): void {
  Object.assign(device, {
    id: row?.id ?? '',
    name: row?.name ?? '',
    serial_number: row?.serial_number ?? '',
    branch_id: row?.branch_id ?? branches.value[0]?.id ?? '',
    is_active: row?.is_active ?? true,
    allowed_ips: row?.allowed_ips ?? '',
  })
  refusedIp.value = row?.last_refused_ip ?? null
  errors.value = {}
  deviceOpen.value = true
}
const saveDevice = () => {
  const { id, ...values } = device
  values.allowed_ips = values.allowed_ips.trim()
  return save(
    () => attendanceApi.saveDevice(values, id || undefined),
    () => (deviceOpen.value = false),
  )
}
async function saveLocation(row: (typeof locations.value)[number]): Promise<void> {
  try {
    await attendanceApi.saveLocation(row.id, {
      latitude: row.latitude || null,
      longitude: row.longitude || null,
      attendance_radius: Number(row.attendance_radius),
    })
    toast.success(t('hr.saved'))
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
function useHere(row: (typeof locations.value)[number]): void {
  navigator.geolocation?.getCurrentPosition((pos) => {
    row.latitude = pos.coords.latitude.toFixed(6)
    row.longitude = pos.coords.longitude.toFixed(6)
  })
}
const pushUrl = computed(() => `${window.location.origin}/iclock/cdata`)

async function load(): Promise<void> {
  ;[branches.value, devices.value, locations.value] = await Promise.all([
    servicesApi.branches(),
    attendanceApi.devices(),
    attendanceApi.locations(),
  ])
}
onMounted(load)
</script>

<template>
  <div>
    <div class="grid gap-5 lg:grid-cols-2">
      <AppCard :title="t('hr.setup.devices')" :padded="false">
        <template #actions
          ><AppButton size="sm" :icon="Plus" @click="editDevice()">{{ t('hr.add') }}</AppButton></template
        >
        <p class="border-b border-line px-5 py-3 text-xs text-muted">
          {{ t('hr.devices_hint') }} <code dir="ltr" class="rounded bg-surface-muted px-1">{{ pushUrl }}</code>
        </p>
        <ul class="divide-y divide-line">
          <li v-for="row in devices" :key="row.id" class="flex items-center justify-between px-5 py-3 text-sm">
            <span>
              <span class="font-medium">{{ row.name }}</span> <span class="font-mono text-xs text-muted">{{ row.serial_number }}</span>
              <span class="block text-xs text-muted"
                >{{ name(row.branch) }} ·
                {{ row.last_seen_at ? t('hr.last_seen', { date: format.date(row.last_seen_at) }) : t('hr.never_seen') }}</span
              >
              <span v-if="!row.allowed_ips" class="block text-xs text-warning">{{ t('hr.device_no_ips') }}</span>
              <span v-if="row.last_refused_ip" class="block text-xs text-danger" dir="auto">{{
                t('hr.device_refused', { ip: row.last_refused_ip })
              }}</span>
            </span>
            <span class="inline-flex gap-1">
              <AppButton size="sm" variant="ghost" @click="editDevice(row)">{{ t('common.edit') }}</AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="remove(() => attendanceApi.removeDevice(row.id))"
              />
            </span>
          </li>
          <li v-if="!devices.length" class="px-5 py-4 text-sm text-muted">{{ t('hr.no_devices') }}</li>
        </ul>
      </AppCard>
      <AppCard :title="t('hr.branch_locations')">
        <p class="mb-4 text-xs text-muted">{{ t('hr.locations_hint') }}</p>
        <div
          v-for="row in locations"
          :key="row.id"
          class="mb-4 grid grid-cols-2 gap-3 border-b border-line pb-4 last:border-0 sm:grid-cols-4"
        >
          <p class="col-span-2 font-medium sm:col-span-4">{{ name(row) }}</p>
          <AppInput v-model="row.latitude" :label="t('hr.latitude')" dir="ltr" />
          <AppInput v-model="row.longitude" :label="t('hr.longitude')" dir="ltr" />
          <AppInput v-model="row.attendance_radius" type="number" min="20" :label="t('hr.radius_m')" />
          <div class="flex items-end gap-1">
            <AppButton size="sm" variant="ghost" @click="useHere(row)">{{ t('hr.use_here') }}</AppButton>
            <AppButton size="sm" @click="saveLocation(row)">{{ t('common.save') }}</AppButton>
          </div>
        </div>
      </AppCard>
    </div>
    <AppDialog v-model:open="deviceOpen" :title="t('hr.device')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="device.name" :label="t('hr.name')" :error="errors.name" required />
        <AppInput
          v-model="device.serial_number"
          :label="t('hr.serial_number')"
          :hint="t('hr.serial_hint')"
          :error="errors.serial_number"
          dir="ltr"
          required
        />
        <AppSelect v-model="device.branch_id" :label="t('hr.branch')" :options="branches.map((b) => ({ value: b.id, label: name(b) }))" />
        <div class="pt-6"><AppCheckbox v-model="device.is_active" :label="t('common.active')" /></div>
        <div class="sm:col-span-2">
          <AppInput
            v-model="device.allowed_ips"
            :label="t('hr.device_ips')"
            :hint="t('hr.device_ips_hint')"
            :error="errors.allowed_ips"
            dir="ltr"
            data-test="device-ips"
          />
          <button
            v-if="refusedIp && !device.allowed_ips.includes(refusedIp)"
            type="button"
            class="mt-1 text-xs text-primary hover:underline"
            @click="device.allowed_ips = [device.allowed_ips.trim(), refusedIp].filter(Boolean).join(', ')"
          >
            {{ t('hr.device_add_refused', { ip: refusedIp }) }}
          </button>
        </div>
      </div>
      <template #footer>
        <AppButton @click="deviceOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveDevice">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
