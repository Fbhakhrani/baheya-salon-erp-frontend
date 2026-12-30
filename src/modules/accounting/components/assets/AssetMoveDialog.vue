<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useToast } from '@/composables/useToast'
import { inventoryApi } from '@/modules/inventory/api'
import EmployeeSelect from '@/modules/people/components/EmployeeSelect.vue'
import { formErrors } from '@/modules/purchasing/shared'
import type { Warehouse } from '@/types/api'
import { accountingApi, type AssetMoveMode, type FixedAsset } from '../../api'
import { today, useBooks } from '../../shared'

const open = defineModel<boolean>('open', { required: true })
/**
 * Handing an asset to an employee, taking it back into a warehouse, or moving it between
 * warehouses. Going to another branch moves it onto that branch's books.
 */
const props = defineProps<{ asset: FixedAsset | null; mode: AssetMoveMode }>()
const emit = defineEmits<{ moved: [] }>()
const { t } = useI18n()
const toast = useToast()
const { local } = useBooks()

const warehouses = ref<Warehouse[]>([])
const form = reactive({ employee_id: null as string | null, warehouse_id: '', date: today(), condition: '', notes: '' })
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const places = computed(() => warehouses.value.filter((w) => w.is_active && w.id !== props.asset?.warehouse_id))
const title = computed(() => t(`assets.move.${props.mode}`))
/** The employee chosen's branch (handing over). */
const pickedBranch = ref<string | null>(null)
/**
 * Whether it goes to another branch's books: the branch of the employee, or of the warehouse
 * (a company warehouse, like Sulai, has none: the asset stays on its branch's books).
 */
const movesBooks = computed(() => {
  const to = props.mode === 'assign' ? pickedBranch.value : (warehouses.value.find((w) => w.id === form.warehouse_id)?.branch_id ?? null)
  return to !== null && !!props.asset?.branch_id && to !== props.asset.branch_id
})

onMounted(async () => {
  warehouses.value = await inventoryApi.warehouses().catch(() => [])
})

watch(open, (shown) => {
  if (!shown) return
  Object.assign(form, { employee_id: null, warehouse_id: '', date: today(), condition: '', notes: '' })
  pickedBranch.value = null
  errors.value = {}
})

async function save(): Promise<void> {
  if (!props.asset) return
  saving.value = true
  errors.value = {}
  const optional = (v: string) => v.trim() || null
  try {
    if (props.mode === 'assign')
      await accountingApi.assignAsset(props.asset.id, {
        employee_id: form.employee_id ?? '',
        date: form.date,
        condition: optional(form.condition),
        notes: optional(form.notes),
      })
    else if (props.mode === 'return')
      await accountingApi.takeBackAsset(props.asset.id, {
        warehouse_id: form.warehouse_id,
        date: form.date,
        condition: optional(form.condition),
        notes: optional(form.notes),
      })
    else await accountingApi.moveAsset(props.asset.id, { warehouse_id: form.warehouse_id, date: form.date, notes: optional(form.notes) })
    toast.success(t('assets.move.done'))
    open.value = false
    emit('moved')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="title">
    <form v-if="asset" id="asset-move-form" class="grid gap-4" @submit.prevent="save">
      <p class="text-sm text-ink-soft">
        <span class="font-mono text-xs text-muted">{{ asset.code }}</span> {{ local(asset.name_en, asset.name_ar) }}
        <span v-if="asset.serial_number" class="text-muted" dir="ltr"> · {{ asset.serial_number }}</span>
      </p>
      <EmployeeSelect
        v-if="mode === 'assign'"
        v-model="form.employee_id"
        :label="t('assets.holder')"
        :error="errors.employee_id"
        :exclude="asset.employee_id"
        required
        @picked="(e) => (pickedBranch = e?.branch_id ?? null)"
      />
      <AppSelect
        v-else
        v-model="form.warehouse_id"
        :label="mode === 'return' ? t('assets.move.into') : t('assets.move.to')"
        :options="[
          { value: '', label: t('inventory.choose') },
          ...places.map((w) => ({ value: w.id, label: local(w.name_en, w.name_ar) })),
        ]"
        :error="errors.warehouse_id"
        required
      />
      <AppInput v-model="form.date" type="date" :max="today()" :label="t('accounting.date')" :error="errors.date" required />
      <AppInput
        v-if="mode !== 'move'"
        v-model="form.condition"
        :label="t('assets.move.condition')"
        :hint="t('assets.move.condition_hint')"
        :error="errors.condition"
      />
      <AppInput v-model="form.notes" :label="t('accounting.transfers.notes')" :error="errors.notes" />
      <p v-if="movesBooks" class="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">{{ t('assets.move.books_hint') }}</p>
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="asset-move-form" :loading="saving">{{ title }}</AppButton>
    </template>
  </AppDialog>
</template>
