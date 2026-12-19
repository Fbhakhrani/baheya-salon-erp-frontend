<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import { useSession } from '@/modules/auth/session'
import { leaveApi } from '../../api'
import type { LeaveType } from '../../types'
import DataTable from '../DataTable.vue'
import { useSetupForm } from '../../composables/useSetupForm'
import { usePeople } from '../../util'

/** Leave types: the statutory ones (names only) and the company's own. */
const { t, name, options } = usePeople()
const session = useSession()
const { busy, errors, save } = useSetupForm(load)

const leaveTypes = ref<LeaveType[]>([])
const typeOpen = ref(false)
const leaveType = reactive({
  id: '',
  name_en: '',
  name_ar: '',
  pay: 'full',
  max_days: null as number | null,
  gender: null as string | null,
  requires_attachment: false,
  is_active: true,
})
function editType(row?: LeaveType): void {
  Object.assign(leaveType, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    pay: row?.pay ?? 'full',
    max_days: row?.max_days ?? null,
    gender: row?.gender ?? null,
    requires_attachment: row?.requires_attachment ?? false,
    is_active: row?.is_active ?? true,
  })
  typeOpen.value = true
}
const saveType = () => {
  const { id, ...values } = leaveType
  const payload = leaveTypes.value.find((x) => x.id === id)?.key
    ? { name_en: values.name_en, name_ar: values.name_ar, is_active: values.is_active, requires_attachment: values.requires_attachment }
    : values
  return save(
    () => leaveApi.saveType(payload, id || undefined),
    () => (typeOpen.value = false),
  )
}

const typeColumns = computed<Column[]>(() => [
  { key: 'name', label: t('hr.leave_type') },
  { key: 'pay', label: t('hr.pay') },
  { key: 'max_days', label: t('hr.max'), align: 'end' },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  leaveTypes.value = await leaveApi.types()
}
onMounted(load)
</script>

<template>
  <div>
    <AppCard :title="t('hr.setup.leave_types')" :padded="false">
      <template #actions
        ><AppButton v-if="session.can('leave.manage')" size="sm" :icon="Plus" @click="editType()">{{ t('hr.add') }}</AppButton></template
      >
      <p class="border-b border-line px-5 py-3 text-sm text-muted">{{ t('hr.leave_types_hint') }}</p>
      <DataTable :rows="leaveTypes" :columns="typeColumns">
        <template #cell-name="{ row }">
          <span :class="row.is_active === false ? 'text-muted line-through' : ''">{{ name(row) }}</span>
          <span v-if="row.key" class="ms-2 text-xs text-muted">{{ t('hr.statutory') }}</span>
        </template>
        <template #cell-pay="{ row }">{{ t(`hr.leave_pay.${row.pay}`) }}</template>
        <template #cell-max_days="{ row }">{{ row.max_days ?? '—' }}</template>
        <template #cell-actions="{ row }"
          ><AppButton v-if="session.can('leave.manage')" size="sm" variant="ghost" @click="editType(row)">{{
            t('common.edit')
          }}</AppButton></template
        >
      </DataTable>
    </AppCard>

    <AppDialog v-model:open="typeOpen" :title="t('hr.leave_type')">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="leaveType.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="leaveType.name_ar" :label="t('hr.name_ar')" dir="rtl" />
        <template v-if="!leaveTypes.find((x) => x.id === leaveType.id)?.key">
          <AppSelect v-model="leaveType.pay" :label="t('hr.pay')" :options="options('hr.leave_pay', ['full', 'unpaid'])" />
          <AppInput v-model="leaveType.max_days" type="number" min="1" :label="t('hr.max_days_label')" />
          <AppSelect
            v-model="leaveType.gender"
            :label="t('hr.gender')"
            :options="options('hr.genders', ['female', 'male'])"
            :placeholder="t('hr.any')"
          />
        </template>
        <AppCheckbox v-model="leaveType.requires_attachment" class="sm:col-span-2" :label="t('hr.requires_attachment')" />
        <AppCheckbox v-model="leaveType.is_active" class="sm:col-span-2" :label="t('common.active')" />
      </div>
      <template #footer>
        <AppButton @click="typeOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveType">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
