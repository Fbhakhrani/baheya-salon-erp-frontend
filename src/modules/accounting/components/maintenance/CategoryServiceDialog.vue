<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useToast } from '@/composables/useToast'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type Named } from '../../api'
import { useBooks } from '../../shared'
import ServicePlanFields from './ServicePlanFields.vue'

const open = defineModel<boolean>('open', { required: true })
/** The same regular servicing for every asset in use of a category (all air conditioners every 6 months). */
defineProps<{ categories: (Named & { code: string })[] }>()
const { t } = useI18n()
const toast = useToast()
const { local } = useBooks()

const form = reactive({ category_id: '', title: '', every_months: '6', next_due_on: '' })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

watch(open, (shown) => {
  if (!shown) return
  Object.assign(form, { category_id: '', title: '', every_months: '6', next_due_on: '' })
  errors.value = {}
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const created = await accountingApi.planCategoryService({
      category_id: form.category_id,
      title: form.title.trim(),
      every_months: Number(form.every_months),
      next_due_on: form.next_due_on,
    })
    toast.success(t('maintenance.plans.created', { n: created }, created))
    open.value = false
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('maintenance.plans.for_category')">
    <form id="category-service-form" class="grid gap-4" @submit.prevent="save">
      <p class="text-sm text-ink-soft">{{ t('maintenance.plans.for_category_hint') }}</p>
      <AppSelect
        v-model="form.category_id"
        :label="t('assets.category')"
        :options="[
          { value: '', label: t('assets.pick_category') },
          ...categories.map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) })),
        ]"
        :error="errors.category_id"
        required
      />
      <ServicePlanFields v-model="form" :errors="errors" />
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="category-service-form" :loading="saving">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
