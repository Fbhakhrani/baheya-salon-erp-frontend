<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useSession } from '@/modules/auth/session'
import { payrollApi } from '../../api'
import { useSetupForm } from '../../composables/useSetupForm'
import { usePeople } from '../../util'

/** Salary file layouts for the banks: which fields, in which order, with what separator. */
const { t } = usePeople()
const session = useSession()
const { busy, errors, save, remove } = useSetupForm(load)

const layouts = ref<Awaited<ReturnType<typeof payrollApi.layouts>> | null>(null)
const layoutOpen = ref(false)
const layout = reactive({
  id: '',
  name: '',
  delimiter: ',',
  with_header: true,
  bank_only: true,
  columns: [] as { field: string; header: string }[],
})
function editLayout(row?: NonNullable<typeof layouts.value>['data'][number]): void {
  Object.assign(layout, {
    id: row?.id ?? '',
    name: row?.name ?? '',
    delimiter: row?.delimiter ?? ',',
    with_header: row?.with_header ?? true,
    bank_only: row?.bank_only ?? true,
    columns: (
      row?.columns ?? [
        { field: 'iban', header: 'IBAN' },
        { field: 'net', header: 'Amount' },
      ]
    ).map((c) => ({ ...c })),
  })
  errors.value = {}
  layoutOpen.value = true
}
const saveLayout = () => {
  const { id, ...values } = layout
  return save(
    () => payrollApi.saveLayout(values, id || undefined),
    () => (layoutOpen.value = false),
  )
}

async function load(): Promise<void> {
  layouts.value = await payrollApi.layouts()
}
onMounted(load)
</script>

<template>
  <div>
    <AppCard :title="t('hr.setup.salary_files')" :padded="false">
      <template #actions
        ><AppButton v-if="session.can('payroll.manage')" size="sm" :icon="Plus" @click="editLayout()">{{
          t('hr.add')
        }}</AppButton></template
      >
      <p class="border-b border-line px-5 py-3 text-sm text-muted">{{ t('hr.salary_files_hint') }}</p>
      <ul class="divide-y divide-line">
        <li v-for="row in layouts?.data ?? []" :key="row.id" class="flex items-center justify-between gap-3 px-5 py-3 text-sm">
          <span class="min-w-0">
            <span class="font-medium">{{ row.name }}</span>
            <span class="block truncate text-xs text-muted" dir="ltr">{{
              row.columns.map((c) => c.header).join(row.delimiter === '\\t' ? ' ⇥ ' : ` ${row.delimiter} `)
            }}</span>
          </span>
          <span v-if="session.can('payroll.manage')" class="inline-flex gap-1">
            <AppButton size="sm" variant="ghost" @click="editLayout(row)">{{ t('common.edit') }}</AppButton>
            <AppButton
              size="sm"
              variant="ghost"
              :icon="Trash2"
              :aria-label="t('common.delete')"
              @click="remove(() => payrollApi.removeLayout(row.id))"
            />
          </span>
        </li>
      </ul>
    </AppCard>

    <AppDialog v-model:open="layoutOpen" :title="t('hr.salary_file')" size="lg">
      <div class="grid gap-4 sm:grid-cols-3">
        <AppInput v-model="layout.name" :label="t('hr.name')" :error="errors.name" required />
        <AppSelect
          v-model="layout.delimiter"
          :label="t('hr.delimiter')"
          :options="[
            { value: ',', label: ', (comma)' },
            { value: ';', label: '; (semicolon)' },
            { value: '|', label: '| (pipe)' },
            { value: '\\t', label: 'Tab' },
          ]"
        />
        <div class="flex flex-col gap-2 pt-6">
          <AppCheckbox v-model="layout.with_header" :label="t('hr.with_header')" />
          <AppCheckbox v-model="layout.bank_only" :label="t('hr.bank_only')" />
        </div>
      </div>
      <div v-for="(column, index) in layout.columns" :key="index" class="mt-3 flex items-end gap-3">
        <AppSelect
          v-model="column.field"
          class="flex-1"
          :label="index === 0 ? t('hr.field') : undefined"
          :options="(layouts?.fields ?? []).map((f) => ({ value: f, label: t(`hr.file_fields.${f}`) }))"
        />
        <AppInput v-model="column.header" class="flex-1" :label="index === 0 ? t('hr.column_header') : undefined" dir="ltr" />
        <AppButton variant="ghost" :icon="Trash2" :aria-label="t('common.delete')" @click="layout.columns.splice(index, 1)" />
      </div>
      <AppButton class="mt-3" size="sm" :icon="Plus" @click="layout.columns.push({ field: 'net', header: 'Amount' })">{{
        t('hr.add_column')
      }}</AppButton>
      <p v-if="errors.columns" class="mt-2 text-xs text-danger">{{ errors.columns }}</p>
      <template #footer>
        <AppButton @click="layoutOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" @click="saveLayout">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
