<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import { hrApi } from '../../api'
import type { Named } from '../../types'
import DataTable from '../DataTable.vue'
import { useSetupForm } from '../../composables/useSetupForm'
import { usePeople } from '../../util'

/** Departments, positions and allowance types. */
const { t, name } = usePeople()
const { busy, errors, save, remove } = useSetupForm(load)

type Kind = 'departments' | 'positions' | 'allowance-types'
const lists = reactive<Record<Kind, (Named & { department_id?: string | null; in_actual_wage?: boolean; in_gosi_wage?: boolean })[]>>({
  departments: [],
  positions: [],
  'allowance-types': [],
})
const itemOpen = ref(false)
const itemKind = ref<Kind>('departments')
const item = reactive({ id: '', name_en: '', name_ar: '', department_id: null as string | null, in_actual_wage: true, in_gosi_wage: false })
function editItem(kind: Kind, row?: (typeof lists)[Kind][number]): void {
  itemKind.value = kind
  Object.assign(item, {
    id: row?.id ?? '',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    department_id: row?.department_id ?? null,
    in_actual_wage: row?.in_actual_wage ?? true,
    in_gosi_wage: row?.in_gosi_wage ?? false,
  })
  errors.value = {}
  itemOpen.value = true
}
const saveItem = () => {
  const { id, ...values } = item
  const payload: Record<string, unknown> = { name_en: values.name_en, name_ar: values.name_ar }
  if (itemKind.value === 'positions') payload.department_id = values.department_id
  if (itemKind.value === 'allowance-types')
    Object.assign(payload, { in_actual_wage: values.in_actual_wage, in_gosi_wage: values.in_gosi_wage })
  return save(
    () => hrApi.saveItem(itemKind.value, payload, id || undefined),
    () => (itemOpen.value = false),
  )
}

const nameColumns = computed<Column[]>(() => [
  { key: 'name', label: t('hr.name') },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  ;[lists.departments, lists.positions, lists['allowance-types']] = await Promise.all([
    hrApi.list('departments'),
    hrApi.list('positions'),
    hrApi.list('allowance-types'),
  ])
}
onMounted(load)
</script>

<template>
  <div>
    <div class="grid gap-5 lg:grid-cols-3">
      <AppCard
        v-for="kind in ['departments', 'positions', 'allowance-types'] as const"
        :key="kind"
        :title="t(`hr.setup.${kind}`)"
        :padded="false"
      >
        <template #actions
          ><AppButton size="sm" :icon="Plus" @click="editItem(kind)">{{ t('hr.add') }}</AppButton></template
        >
        <DataTable :rows="lists[kind]" :columns="nameColumns" :empty-text="t('hr.none_yet')">
          <template #cell-name="{ row }">
            {{ name(row) }}
            <span v-if="kind === 'positions' && row.department_id" class="block text-xs text-muted">{{
              name(lists.departments.find((d) => d.id === row.department_id))
            }}</span>
            <span v-if="kind === 'allowance-types'" class="block text-xs text-muted">
              {{ row.in_actual_wage ? t('hr.in_actual_wage') : t('hr.not_in_actual_wage')
              }}<template v-if="row.in_gosi_wage"> · {{ t('hr.in_gosi_wage') }}</template>
            </span>
          </template>
          <template #cell-actions="{ row }">
            <span class="inline-flex gap-1">
              <AppButton size="sm" variant="ghost" @click="editItem(kind, row)">{{ t('common.edit') }}</AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                :icon="Trash2"
                :aria-label="t('common.delete')"
                @click="remove(() => hrApi.removeItem(kind, row.id))"
              />
            </span>
          </template>
        </DataTable>
      </AppCard>
    </div>
    <AppDialog v-model:open="itemOpen" :title="t(`hr.setup.${itemKind}`)">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="item.name_en" :label="t('hr.name_en')" :error="errors.name_en" required />
        <AppInput v-model="item.name_ar" :label="t('hr.name_ar')" dir="rtl" :error="errors.name_ar" />
        <AppSelect
          v-if="itemKind === 'positions'"
          v-model="item.department_id"
          class="sm:col-span-2"
          :label="t('hr.department')"
          :options="lists.departments.map((d) => ({ value: d.id as string | null, label: name(d) }))"
          placeholder="—"
        />
        <template v-if="itemKind === 'allowance-types'">
          <AppCheckbox
            v-model="item.in_actual_wage"
            class="sm:col-span-2"
            :label="t('hr.in_actual_wage')"
            :description="t('hr.in_actual_wage_hint')"
          />
          <AppCheckbox
            v-model="item.in_gosi_wage"
            class="sm:col-span-2"
            :label="t('hr.in_gosi_wage')"
            :description="t('hr.in_gosi_wage_hint')"
          />
        </template>
      </div>
      <template #footer>
        <AppButton @click="itemOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveItem">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
