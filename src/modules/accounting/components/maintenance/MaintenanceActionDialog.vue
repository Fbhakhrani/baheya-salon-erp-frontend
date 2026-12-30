<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import EmployeeSelect from '@/modules/people/components/EmployeeSelect.vue'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type MaintenanceDetail, type MaintenanceTreatment } from '../../api'
import { today, useBooks } from '../../shared'
import type { MaintenanceAction } from './maintenance'

const open = defineModel<boolean>('open', { required: true })
/**
 * What is done to a job: approving it (who does the work), rejecting it, completing it (what was
 * done, and whether it is a big repair added to the asset), or entering the supplier's bill.
 */
const props = defineProps<{ job: MaintenanceDetail; action: MaintenanceAction }>()
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const toast = useToast()
const { local, amount } = useBooks()

interface ActionForm {
  handler: 'supplier' | 'internal'
  supplier_id: string
  /** In-house: an employee, or someone off the payroll by name. */
  technician_employee_id: string | null
  technician_name: string
  expected_on: string
  note: string
  completed_on: string
  work_done: string
  treatment: MaintenanceTreatment
  life_added_months: string
  number: string
  bill_date: string
  amount: string
  vat_rate: number
}
const blank = (): ActionForm => ({
  handler: props.job.handler ?? 'supplier',
  supplier_id: props.job.supplier_id ?? '',
  technician_employee_id: props.job.technician_employee_id,
  technician_name: props.job.technician_name ?? '',
  expected_on: '',
  note: '',
  completed_on: today(),
  work_done: '',
  treatment: 'expense',
  life_added_months: '0',
  number: '',
  bill_date: props.job.completed_on ?? today(),
  amount: '',
  vat_rate: 15,
})
const form = reactive<ActionForm>(blank())
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const suppliers = computed(() => [
  { value: '', label: t('inventory.choose') },
  ...props.job.suppliers.map((s) => ({ value: s.id, label: `${local(s.name_en, s.name_ar)} · ${s.code}` })),
])
const vat = computed(() => (Number(form.amount) || 0) * (form.vat_rate / 100))

watch(open, (shown) => {
  if (!shown) return
  Object.assign(form, blank())
  errors.value = {}
})

const optional = (v: string) => v.trim() || null

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const supplier = form.handler === 'supplier' ? form.supplier_id || null : null
  const technician = form.handler === 'internal' ? form.technician_employee_id || null : null
  const technicianName = form.handler === 'internal' && !technician ? optional(form.technician_name) : null
  try {
    if (props.action === 'approve')
      await accountingApi.approveMaintenance(props.job.id, {
        handler: form.handler,
        supplier_id: supplier,
        technician_employee_id: technician,
        technician_name: technicianName,
        expected_on: form.expected_on || null,
        note: optional(form.note),
      })
    else if (props.action === 'reject') await accountingApi.rejectMaintenance(props.job.id, form.note.trim())
    else if (props.action === 'complete')
      await accountingApi.completeMaintenance(props.job.id, {
        completed_on: form.completed_on,
        work_done: form.work_done.trim(),
        treatment: form.treatment,
        life_added_months: form.treatment === 'capitalise' ? Number(form.life_added_months) || 0 : null,
        handler: form.handler,
        supplier_id: supplier,
        technician_employee_id: technician,
        technician_name: technicianName,
      })
    else
      await accountingApi.addMaintenanceBill(props.job.id, {
        supplier_id: form.supplier_id,
        number: optional(form.number),
        bill_date: form.bill_date,
        amount: String(form.amount),
        vat_rate: form.vat_rate,
      })
    toast.success(t(`maintenance.done.${props.action}`))
    open.value = false
    emit('done')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="`${job.code} · ${t(`maintenance.actions.${action}`)}`">
    <form id="maintenance-action-form" class="grid gap-4" @submit.prevent="save">
      <template v-if="action === 'approve' || action === 'complete'">
        <div class="flex gap-4 text-sm">
          <label v-for="h in ['supplier', 'internal'] as const" :key="h" class="flex items-center gap-2">
            <input v-model="form.handler" type="radio" :value="h" class="accent-(--color-primary)" />
            {{ t(`maintenance.handler.${h}`) }}
          </label>
        </div>
        <AppSelect
          v-if="form.handler === 'supplier'"
          v-model="form.supplier_id"
          :label="t('maintenance.supplier')"
          :options="suppliers"
          :error="errors.supplier_id"
          required
        />
        <template v-else>
          <EmployeeSelect
            v-model="form.technician_employee_id"
            :label="t('maintenance.technician')"
            :placeholder="t('maintenance.technician_other')"
            :error="errors.technician_employee_id"
          />
          <AppInput
            v-if="!form.technician_employee_id"
            v-model="form.technician_name"
            :label="t('maintenance.technician_name')"
            :hint="t('maintenance.technician_name_hint')"
            :error="errors.technician_name"
          />
        </template>
      </template>

      <template v-if="action === 'approve'">
        <AppInput v-model="form.expected_on" type="date" :min="today()" :label="t('maintenance.expected_on')" :error="errors.expected_on" />
        <AppInput v-model="form.note" :label="t('assets.requests.note')" :error="errors.note" />
      </template>

      <AppTextarea v-if="action === 'reject'" v-model="form.note" :label="t('maintenance.reject_reason')" :error="errors.note" required />

      <template v-if="action === 'complete'">
        <AppInput v-model="form.completed_on" type="date" :label="t('maintenance.completed_on')" :error="errors.completed_on" required />
        <AppTextarea v-model="form.work_done" :label="t('maintenance.work_done')" :error="errors.work_done" required />
        <fieldset class="space-y-2">
          <legend class="mb-1 text-sm font-medium text-ink">{{ t('maintenance.treatment.label') }}</legend>
          <label
            v-for="k in ['expense', 'capitalise'] as const"
            :key="k"
            class="flex cursor-pointer gap-3 rounded-lg border p-3 text-sm"
            :class="form.treatment === k ? 'border-primary bg-primary/5' : 'border-line hover:bg-surface-muted'"
          >
            <input v-model="form.treatment" type="radio" :value="k" class="mt-0.5 accent-(--color-primary)" />
            <span>
              <span class="block font-medium">{{ t(`maintenance.treatment.${k}`) }}</span>
              <span class="block text-xs text-muted">{{ t(`maintenance.treatment.${k}_hint`) }}</span>
            </span>
          </label>
        </fieldset>
        <p v-if="errors.treatment" class="text-xs text-danger">{{ errors.treatment }}</p>
        <AppInput
          v-if="form.treatment === 'capitalise'"
          v-model="form.life_added_months"
          type="number"
          min="0"
          max="240"
          dir="ltr"
          :label="t('maintenance.life_added')"
          :hint="t('maintenance.life_added_hint')"
          :error="errors.life_added_months"
        />
        <p class="text-xs text-muted">{{ t('maintenance.bill_after') }}</p>
      </template>

      <template v-if="action === 'bill'">
        <p class="text-sm text-ink-soft">
          {{ job.treatment === 'capitalise' ? t('maintenance.bill_capitalise') : t('maintenance.bill_expense') }}
        </p>
        <AppSelect
          v-model="form.supplier_id"
          :label="t('maintenance.supplier')"
          :options="suppliers"
          :error="errors.supplier_id"
          required
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <AppInput v-model="form.number" :label="t('maintenance.bill_number')" :error="errors.number" />
          <AppInput v-model="form.bill_date" type="date" :label="t('maintenance.bill_date')" :error="errors.bill_date" required />
          <AppInput
            v-model="form.amount"
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            :label="t('assets.cost_hint')"
            :error="errors.amount"
            required
          />
          <AppSelect
            v-model="form.vat_rate"
            :label="t('maintenance.vat')"
            :options="[
              { value: 15, label: '15%' },
              { value: 0, label: '0%' },
            ]"
            :error="errors.vat_rate"
          />
        </div>
        <p class="text-sm" dir="ltr">
          {{ t('maintenance.bill_total', { vat: amount(vat), total: amount((Number(form.amount) || 0) + vat) }) }}
        </p>
      </template>
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton :variant="action === 'reject' ? 'danger' : 'primary'" type="submit" form="maintenance-action-form" :loading="saving">{{
        t(`maintenance.actions.${action}`)
      }}</AppButton>
    </template>
  </AppDialog>
</template>
