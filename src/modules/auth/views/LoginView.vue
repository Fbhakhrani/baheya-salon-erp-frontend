<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useToast } from '@/composables/useToast'
import TwoFactorPanel from '@/modules/auth/components/TwoFactorPanel.vue'
import { isTwoFactorStep, useSession, type TwoFactorStep } from '@/modules/auth/session'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const toast = useToast()

const form = reactive({ email: '', password: '', remember: true })
const errors = ref<Record<string, string>>({})
const submitting = ref(false)
/** Set when the password was right and the authenticator app's code comes next. */
const step = ref<TwoFactorStep | null>(null)

async function submit(): Promise<void> {
  submitting.value = true
  errors.value = {}
  try {
    const result = await session.login(form.email, form.password, form.remember)
    if (isTwoFactorStep(result)) {
      step.value = result
      return
    }
    await enter()
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    submitting.value = false
  }
}

async function enter(): Promise<void> {
  const redirect =
    typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') && !route.query.redirect.startsWith('//')
      ? route.query.redirect
      : null
  await router.push(redirect ?? { name: 'dashboard' })
}

/** Back to the password (the code step timed out or had too many wrong codes). */
function restart(): void {
  step.value = null
  form.password = ''
}
</script>

<template>
  <div>
    <TwoFactorPanel v-if="step" :step="step" @done="enter" @restart="restart" />
    <template v-else>
      <h1 class="text-2xl font-semibold">{{ t('auth.welcome_back') }}</h1>
      <p class="mt-2 text-sm text-muted">{{ t('auth.sign_in_subtitle') }}</p>

      <form class="mt-8 space-y-4" novalidate @submit.prevent="submit">
        <AppInput
          v-model="form.email"
          :label="t('auth.email')"
          type="email"
          autocomplete="email"
          dir="ltr"
          required
          :error="errors.email"
        />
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
    </template>
  </div>
</template>
