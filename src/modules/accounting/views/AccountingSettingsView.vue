<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { RefreshCw } from 'lucide-vue-next'
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import AccountingTabs from '../components/AccountingTabs.vue'
import { accountingApi } from '../api'
import { fieldErrors } from '../shared'

/** Closing the books (lock date), where they start, and posting the history again. */
const { t } = useI18n()
const toast = useToast()

const form = reactive({ lock_date: '', start_date: '' })
const loaded = ref(false)
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const queued = ref(false)

onMounted(async () => {
  try {
    const s = await accountingApi.settings()
    form.lock_date = s.lock_date ?? ''
    form.start_date = s.start_date ?? ''
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loaded.value = true
  }
})

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    await accountingApi.saveSettings({ lock_date: form.lock_date || null, start_date: form.start_date || null })
    toast.success(t('accounting.saved'))
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) errors.value = fields
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function catchUp(): Promise<void> {
  if (!(await ask.confirm(t('accounting.settings.catch_up_confirm')))) return
  try {
    await accountingApi.catchUp()
    queued.value = true
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')" />
    <AccountingTabs />

    <PageLoader v-if="!loaded" />
    <div v-else class="grid max-w-3xl gap-4">
      <AppCard :title="t('accounting.settings.title')">
        <form class="grid gap-4 sm:grid-cols-2" @submit.prevent="save">
          <AppInput
            v-model="form.lock_date"
            type="date"
            :label="t('accounting.settings.lock_date')"
            :hint="t('accounting.settings.lock_hint')"
            :error="errors.lock_date"
          />
          <AppInput
            v-model="form.start_date"
            type="date"
            :label="t('accounting.settings.start_date')"
            :hint="t('accounting.settings.start_hint')"
            :error="errors.start_date"
          />
          <div class="flex justify-end sm:col-span-2">
            <AppButton variant="primary" type="submit" :loading="saving">{{ t('common.save') }}</AppButton>
          </div>
        </form>
      </AppCard>

      <AppCard :title="t('accounting.settings.catch_up')">
        <p class="text-sm text-ink-soft">{{ t('accounting.settings.catch_up_hint') }}</p>
        <p v-if="queued" class="mt-3 rounded-lg bg-success-soft p-3 text-sm text-success">{{ t('accounting.settings.catch_up_queued') }}</p>
        <div class="mt-4 flex justify-end">
          <AppButton :icon="RefreshCw" :disabled="queued" @click="catchUp">{{ t('accounting.settings.catch_up') }}</AppButton>
        </div>
      </AppCard>
    </div>
  </div>
</template>
