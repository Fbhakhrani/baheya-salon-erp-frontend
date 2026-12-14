<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const toast = useToast()

const form = reactive({ email: '', password: '', remember: true })
const errors = ref<Record<string, string>>({})
const submitting = ref(false)

async function submit(): Promise<void> {
  submitting.value = true
  errors.value = {}
  try {
    await session.login(form.email, form.password, form.remember)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : null
    await router.push(redirect ?? { name: 'dashboard' })
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-semibold">{{ t('auth.welcome_back') }}</h1>
    <p class="mt-2 text-sm text-muted">{{ t('auth.sign_in_subtitle') }}</p>

    <form class="mt-8 space-y-4" novalidate @submit.prevent="submit">
      <AppInput v-model="form.email" :label="t('auth.email')" type="email" autocomplete="email" dir="ltr" required :error="errors.email" />
      <AppInput
        v-model="form.password"
        :label="t('auth.password')"
        type="password"
        autocomplete="current-password"
        dir="ltr"
        required
        :error="errors.password"
      />
      <AppCheckbox v-model="form.remember" :label="t('auth.remember_me')" />
      <AppButton type="submit" variant="primary" size="lg" block :loading="submitting">{{ t('auth.sign_in') }}</AppButton>
    </form>
  </div>
</template>
