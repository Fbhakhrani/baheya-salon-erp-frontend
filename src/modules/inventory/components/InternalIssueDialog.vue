<script setup lang="ts">
import { unitName } from '@/modules/inventory/format'
import { PackageCheck, Trash2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useToast } from '@/composables/useToast'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { hrApi } from '@/modules/people/api'
import EmployeeSelect from '@/modules/people/components/EmployeeSelect.vue'
import ProductPicker from './ProductPicker.vue'
import { issuesApi } from '../issuesApi'
import type { Product } from '@/types/api'

/**
 * Materials with no service: to a department or an employee. Consumables (towels, cleaning,
 * office items) leave the stock and are booked as supplies. Custody items (tools, kits,
 * uniforms) go to a named employee, who holds them until they are returned or settled.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ forEmployee?: string | null }>()
const emit = defineEmits<{ issued: [] }>()
const { t, locale } = useI18n()
const toast = useToast()
const { branches, branchId, load: loadBranches } = useBookingBranch()

type Row = { product_id: string; code: string; name_en: string; name_ar: string | null; unit: string; kind: string; quantity: string }
type Department = { id: string; name_en: string; name_ar: string | null; is_active?: boolean }
const departments = ref<Department[]>([])
const branch = ref<string | null>(null)
const departmentId = ref<string | null>(null)
const employeeId = ref<string | null>(null)
const notes = ref('')
const rows = ref<Row[]>([])
const saving = ref(false)
const error = ref('')

watch(open, async (isOpen) => {
  if (!isOpen) return
  await loadBranches()
  if (!departments.value.length) departments.value = (await hrApi.list<Department>('departments')).filter((d) => d.is_active !== false)
  branch.value = branchId.value
  departmentId.value = null
  employeeId.value = props.forEmployee ?? null
  notes.value = ''
  rows.value = []
  error.value = ''
})

const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar) || en
function add(p: Product): void {
  if (!rows.value.some((r) => r.product_id === p.id))
    rows.value.push({
      product_id: p.id,
      code: p.code,
      name_en: p.name_en,
      name_ar: p.name_ar ?? null,
      unit: p.unit,
      kind: p.kind,
      quantity: '1',
    })
}
const hasCustody = computed(() => rows.value.some((r) => r.kind === 'custody'))
const needsEmployee = computed(() => hasCustody.value && !employeeId.value)
const ready = computed(
  () =>
    !!branch.value &&
    (!!departmentId.value || !!employeeId.value) &&
    !needsEmployee.value &&
    !!notes.value.trim() &&
    rows.value.some((r) => Number(r.quantity) > 0),
)

async function save(): Promise<void> {
  if (!branch.value) return
  saving.value = true
  error.value = ''
  try {
    const done = await issuesApi.internal({
      branch_id: branch.value,
      department_id: departmentId.value,
      employee_id: employeeId.value,
      notes: notes.value.trim(),
      lines: rows.value.filter((r) => Number(r.quantity) > 0).map((r) => ({ product_id: r.product_id, quantity: Number(r.quantity) })),
    })
    toast.success(t(hasCustody.value ? 'custody.issued_toast' : 'issues.issued_toast', { code: done.code }))
    open.value = false
    emit('issued')
  } catch (e) {
    const invalid = validationErrors(e)
    error.value = invalid ? (Object.values(invalid.errors)[0]?.[0] ?? invalid.message) : errorMessage(e, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('issues.internal_title')" size="lg">
    <div class="grid gap-4 text-sm">
      <p class="text-muted">{{ t('custody.internal_hint') }}</p>
      <div class="grid gap-3 sm:grid-cols-2">
        <label v-if="branches.length > 1" class="grid gap-1 sm:col-span-2">
          <span class="text-xs font-medium text-ink-soft">{{ t('bookings.branch') }}</span>
          <select v-model="branch" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
          </select>
        </label>
        <label class="grid gap-1">
          <span class="text-xs font-medium text-ink-soft">{{ t('issues.department') }}</span>
          <select v-model="departmentId" class="h-10 rounded-lg border border-line bg-surface px-3">
            <option :value="null">—</option>
            <option v-for="d in departments" :key="d.id" :value="d.id">{{ local(d.name_en, d.name_ar) }}</option>
          </select>
        </label>
        <div>
          <EmployeeSelect v-model="employeeId" :label="t('custody.employee')" :required="hasCustody" />
        </div>
      </div>
      <p class="-mt-2 text-xs text-muted">{{ t('custody.who_hint') }}</p>
      <label class="grid gap-1">
        <span class="text-xs font-medium text-ink-soft">{{ t('issues.what_for') }} *</span>
        <input v-model="notes" maxlength="500" class="h-10 rounded-lg border border-line px-3" :placeholder="t('custody.what_for_hint')" />
      </label>

      <table v-if="rows.length" class="w-full">
        <tbody class="divide-y divide-line">
          <tr v-for="(r, i) in rows" :key="r.product_id">
            <td class="py-1.5">
              {{ local(r.name_en, r.name_ar) }} <span class="font-mono text-xs text-subtle">{{ r.code }}</span>
              <AppBadge v-if="r.kind === 'custody'" tone="info" class="ms-1">{{ t('custody.kinds.custody') }}</AppBadge>
            </td>
            <td class="w-40 py-1.5 text-end">
              <div class="inline-flex items-center gap-1">
                <input
                  v-model="r.quantity"
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  class="h-9 w-24 rounded-lg border border-line px-2 text-end"
                  :aria-label="t('issues.quantity')"
                />
                <span class="w-10 text-start text-xs text-muted">{{ unitName(r.unit, t) }}</span>
              </div>
            </td>
            <td class="w-8 py-1.5 text-end">
              <button
                type="button"
                class="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-muted"
                :aria-label="t('issues.remove')"
                @click="rows.splice(i, 1)"
              >
                <Trash2 class="size-4" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <ProductPicker
        :filters="['active']"
        :branch-id="branch"
        :exclude="rows.map((r) => r.product_id)"
        :placeholder="t('issues.add_any_product')"
        @pick="add"
      />
      <p
        v-if="hasCustody"
        class="rounded-lg px-3 py-2 text-xs"
        :class="needsEmployee ? 'bg-warning-soft text-warning' : 'bg-info-soft text-info'"
      >
        {{ needsEmployee ? t('custody.needs_employee') : t('custody.will_hold') }}
      </p>
      <p v-if="error" class="text-danger" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :icon="PackageCheck" :loading="saving" :disabled="!ready" @click="save">{{
        t('issues.internal_save')
      }}</AppButton>
    </template>
  </AppDialog>
</template>
