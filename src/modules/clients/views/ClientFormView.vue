<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import { clientsApi, type ClientInput } from '@/modules/clients/api'
import type { Branch } from '@/types/api'

const props = defineProps<{ id?: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const toast = useToast()

const editing = computed(() => !!props.id)
const branches = ref<Branch[]>([])
const errors = ref<Record<string, string>>({})
const saving = ref(false)

const form = reactive<Required<Omit<ClientInput, 'tags'>>>({
  first_name: '',
  last_name: '',
  first_name_ar: '',
  last_name_ar: '',
  mobile: '',
  email: '',
  gender: 'female',
  birth_date: null,
  preferred_branch_id: null,
  preferred_language: locale.value === 'en' ? 'en' : 'ar',
  notes: '',
  allergies: '',
  // PDPL: marketing is opt-in, so nothing is ticked until the client agrees.
  marketing_consent: { sms: false, whatsapp: false, email: false },
  is_active: true,
})

onMounted(async () => {
  branches.value = await clientsApi.branches()
  if (props.id) {
    const client = await clientsApi.get(props.id)
    Object.assign(form, {
      ...client,
      mobile: client.mobile.replace(/^\+966/, '0'),
    })
  }
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const client = props.id ? await clientsApi.update(props.id, form) : await clientsApi.create(form)
    toast.success(props.id ? t('clients.saved') : t('clients.created', { code: client.code }))
    await router.push({ name: 'clients.show', params: { id: client.id } })
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="editing ? t('clients.edit') : t('clients.new')">
      <template #actions>
        <AppButton :to="editing ? { name: 'clients.show', params: { id } } : { name: 'clients' }">{{ t('common.cancel') }}</AppButton>
        <AppButton type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>

    <div class="grid gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <AppCard :title="t('clients.personal_details')">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput v-model="form.first_name" :label="t('clients.first_name')" required :error="errors.first_name" />
            <AppInput v-model="form.last_name" :label="t('clients.last_name')" :error="errors.last_name" />
            <AppInput v-model="form.first_name_ar" :label="t('clients.first_name_ar')" dir="rtl" :error="errors.first_name_ar" />
            <AppInput v-model="form.last_name_ar" :label="t('clients.last_name_ar')" dir="rtl" :error="errors.last_name_ar" />
            <AppInput
              v-model="form.mobile"
              :label="t('clients.mobile')"
              type="tel"
              dir="ltr"
              placeholder="05XXXXXXXX"
              required
              :error="errors.mobile"
            />
            <AppInput v-model="form.email" :label="t('clients.email')" type="email" dir="ltr" :error="errors.email" />
            <AppSelect
              v-model="form.gender"
              :label="t('clients.gender')"
              :options="[
                { value: 'female', label: t('clients.female') },
                { value: 'male', label: t('clients.male') },
              ]"
              :error="errors.gender"
            />
            <AppInput v-model="form.birth_date" :label="t('clients.birth_date')" type="date" :error="errors.birth_date" />
          </div>
        </AppCard>

        <AppCard :title="t('clients.care_notes')">
          <div class="grid gap-4">
            <AppTextarea
              v-model="form.allergies"
              :label="t('clients.allergies')"
              :hint="t('clients.allergies_hint')"
              :error="errors.allergies"
            />
            <AppTextarea v-model="form.notes" :label="t('clients.notes')" :rows="4" :error="errors.notes" />
          </div>
        </AppCard>
      </div>

      <div class="space-y-6">
        <AppCard :title="t('clients.preferences')">
          <div class="grid gap-4">
            <AppSelect
              v-model="form.preferred_branch_id"
              :label="t('clients.preferred_branch')"
              :placeholder="t('common.none')"
              :options="branches.map((b) => ({ value: b.id, label: locale === 'ar' ? b.name_ar : b.name_en }))"
              :error="errors.preferred_branch_id"
            />
            <AppSelect
              v-model="form.preferred_language"
              :label="t('clients.language')"
              :options="[
                { value: 'ar', label: 'العربية' },
                { value: 'en', label: 'English' },
              ]"
            />
          </div>
        </AppCard>

        <AppCard :title="t('clients.marketing_consent')">
          <div class="space-y-3">
            <AppCheckbox v-model="form.marketing_consent.whatsapp" label="WhatsApp" />
            <AppCheckbox v-model="form.marketing_consent.sms" label="SMS" />
            <AppCheckbox v-model="form.marketing_consent.email" :label="t('clients.email')" />
            <p class="text-xs text-muted">{{ t('clients.consent_hint') }}</p>
          </div>
        </AppCard>

        <AppCard v-if="editing" :title="t('common.status')">
          <AppCheckbox v-model="form.is_active" :label="t('common.active')" />
        </AppCard>
      </div>
    </div>
  </form>
</template>
