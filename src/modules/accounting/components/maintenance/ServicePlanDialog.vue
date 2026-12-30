<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useToast } from '@/composables/useToast'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type ServicePlan } from '../../api'
import ServicePlanFields from './ServicePlanFields.vue'

const open = defineModel<boolean>('open', { required: true })
/** Regular servicing of one asset: a new plan, or changing one. */
const props = defineProps<{ assetId: string; plan: ServicePlan | null }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const toast = useToast()

const form = reactive({ title: '', every_months: '6', next_due_on: '', is_active: true })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

watch(open, (shown) => {
  if (!shown) return
  const p = props.plan
  Object.assign(
    form,
    p
      ? { title: p.title, every_months: String(p.every_months), next_due_on: p.next_due_on, is_active: p.is_active }
      : { title: '', every_months: '6', next_due_on: '', is_active: true },
  )
  errors.value = {}
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    await accountingApi.saveServicePlan(
      { title: form.title.trim(), every_months: Number(form.every_months), next_due_on: form.next_due_on, is_active: form.is_active },
      props.assetId,
      props.plan?.id,
    )
    toast.success(t('maintenance.plans.saved'))
    open.value = false
    emit('saved')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="plan ? plan.title : t('maintenance.plans.add')">
    <form id="service-plan-form" class="grid gap-4" @submit.prevent="save">
      <ServicePlanFields v-model="form" :errors="errors" />
      <AppCheckbox v-if="plan" v-model="form.is_active" :label="t('maintenance.plans.active')" />
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="service-plan-form" :loading="saving">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
