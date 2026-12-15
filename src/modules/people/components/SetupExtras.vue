<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { onMounted, reactive, ref, watch } from 'vue'
import { http } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { lifecycleApi } from '../api'
import type { ChecklistTemplate } from '../types'
import { errorMessage, usePeople, validationErrors } from '../util'

/** Setup sections: checklist templates and HR policy settings. */
const props = defineProps<{ section: string }>()
const { t, local, options } = usePeople()
const toast = useToast()
const session = useSession()

const templates = ref<ChecklistTemplate[]>([])
const templateOpen = ref(false)
const template = reactive({
  id: '',
  kind: 'onboarding',
  name_en: '',
  name_ar: '',
  is_default: false,
  items: [] as ChecklistTemplate['items'],
})
const settings = ref<Record<string, unknown>>({})
const errors = ref<Record<string, string>>({})
const busy = ref(false)

const POLICIES: { key: string; type: 'number' | 'boolean' }[] = [
  { key: 'hr_document_alert_days', type: 'number' },
  { key: 'hr_default_probation_days', type: 'number' },
  { key: 'hr_default_annual_leave_days', type: 'number' },
  { key: 'attendance_web_clock', type: 'boolean' },
  { key: 'attendance_require_location', type: 'boolean' },
  { key: 'leave_allow_negative', type: 'boolean' },
  { key: 'payroll_deduct_absence', type: 'boolean' },
  { key: 'payroll_deduct_lateness', type: 'boolean' },
]

async function load(): Promise<void> {
  if (props.section === 'checklists') templates.value = await lifecycleApi.templates()
  if (props.section === 'policies') settings.value = (await http.get<{ data: Record<string, unknown> }>('/settings')).data.data
}
onMounted(load)
watch(() => props.section, load)

function editTemplate(row?: ChecklistTemplate): void {
  Object.assign(template, {
    id: row?.id ?? '',
    kind: row?.kind ?? 'onboarding',
    name_en: row?.name_en ?? '',
    name_ar: row?.name_ar ?? '',
    is_default: row?.is_default ?? false,
    items: (row?.items ?? []).map((i) => ({ applies_to: 'all', ...i })),
  })
  errors.value = {}
  templateOpen.value = true
}

async function saveTemplate(): Promise<void> {
  busy.value = true
  try {
    const { id, ...values } = template
    await lifecycleApi.saveTemplate(values, id || undefined)
    templateOpen.value = false
    await load()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}

async function savePolicies(): Promise<void> {
  busy.value = true
  try {
    const values = Object.fromEntries(
      POLICIES.map((p) => [p.key, p.type === 'number' ? Number(settings.value[p.key]) : !!settings.value[p.key]]),
    )
    settings.value = (await http.patch<{ data: Record<string, unknown> }>('/settings', values)).data.data
    toast.success(t('hr.saved'))
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppCard v-if="section === 'checklists'" :title="t('hr.setup.checklists')" :padded="false">
    <template #actions
      ><AppButton size="sm" :icon="Plus" @click="editTemplate()">{{ t('hr.add') }}</AppButton></template
    >
    <p class="border-b border-line px-5 py-3 text-sm text-muted">{{ t('hr.checklist.templates_hint') }}</p>
    <ul class="divide-y divide-line">
      <li v-for="row in templates" :key="row.id" class="flex items-center justify-between px-5 py-3 text-sm">
        <span>
          <span class="font-medium">{{ local(row.name_en, row.name_ar) }}</span>
          <span v-if="row.is_default" class="ms-2 rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">{{ t('hr.default') }}</span>
          <span class="block text-xs text-muted"
            >{{ t(`hr.checklist.kinds.${row.kind}`) }} · {{ t('hr.checklist.tasks_n', { n: row.items.length }) }}</span
          >
        </span>
        <AppButton size="sm" variant="ghost" @click="editTemplate(row)">{{ t('common.edit') }}</AppButton>
      </li>
    </ul>
  </AppCard>

  <AppCard v-else-if="section === 'policies'" :title="t('hr.setup.policies')">
    <div class="grid gap-4 sm:grid-cols-2">
      <template v-for="p in POLICIES" :key="p.key">
        <AppInput
          v-if="p.type === 'number'"
          v-model="settings[p.key] as number"
          type="number"
          min="0"
          :label="t(`hr.policies.${p.key}`)"
          :hint="t(`hr.policies.${p.key}_hint`)"
        />
        <AppCheckbox
          v-else
          :model-value="!!settings[p.key]"
          :label="t(`hr.policies.${p.key}`)"
          :description="t(`hr.policies.${p.key}_hint`)"
          @update:model-value="(v) => (settings[p.key] = v)"
        />
      </template>
    </div>
    <div class="mt-5 flex justify-end">
      <AppButton variant="primary" :loading="busy" :disabled="!session.can('settings.manage')" @click="savePolicies">{{
        t('common.save')
      }}</AppButton>
    </div>
  </AppCard>

  <AppDialog v-model:open="templateOpen" :title="t('hr.checklist.template')" size="lg">
    <div class="grid gap-4 sm:grid-cols-3">
      <AppSelect v-model="template.kind" :label="t('hr.kind')" :options="options('hr.checklist.kinds', ['onboarding', 'offboarding'])" />
      <AppInput v-model="template.name_en" :label="t('hr.name_en')" :error="errors.name_en" />
      <AppInput v-model="template.name_ar" :label="t('hr.name_ar')" dir="rtl" />
    </div>
    <div class="mt-3"><AppCheckbox v-model="template.is_default" :label="t('hr.checklist.use_by_default')" /></div>
    <div class="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
      <div
        v-for="(item, i) in template.items"
        :key="i"
        class="grid grid-cols-2 gap-2 border-b border-line pb-2 sm:grid-cols-[1fr_1fr_7rem_5rem_7rem_auto] sm:items-end"
      >
        <AppInput v-model="item.title_en" :label="i === 0 ? t('hr.name_en') : undefined" />
        <AppInput v-model="item.title_ar" :label="i === 0 ? t('hr.name_ar') : undefined" dir="rtl" />
        <AppSelect
          v-model="item.owner"
          :label="i === 0 ? t('hr.checklist.owner') : undefined"
          :options="options('hr.checklist.owners', ['hr', 'it', 'finance', 'manager', 'admin', 'employee'])"
        />
        <AppInput v-model.number="item.due_days" type="number" :label="i === 0 ? t('hr.checklist.due_days') : undefined" />
        <AppSelect
          v-model="item.applies_to"
          :label="i === 0 ? t('hr.checklist.applies_to') : undefined"
          :options="options('hr.checklist.applies', ['all', 'saudi', 'non_saudi'])"
        />
        <AppButton variant="ghost" :icon="Trash2" :aria-label="t('common.delete')" @click="template.items.splice(i, 1)" />
      </div>
    </div>
    <AppButton
      class="mt-3"
      size="sm"
      :icon="Plus"
      @click="template.items.push({ title_en: '', title_ar: '', owner: 'hr', due_days: 0, applies_to: 'all' })"
      >{{ t('hr.checklist.add_task') }}</AppButton
    >
    <p class="mt-3 text-xs text-muted">{{ t('hr.checklist.due_days_hint') }}</p>
    <p v-if="errors.items" class="mt-2 text-xs text-danger">{{ errors.items }}</p>
    <template #footer>
      <AppButton @click="templateOpen = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="busy" @click="saveTemplate">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
