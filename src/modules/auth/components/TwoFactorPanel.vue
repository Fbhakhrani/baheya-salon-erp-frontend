<script setup lang="ts">
import QRCode from 'qrcode'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useToast } from '@/composables/useToast'
import { useSession, type TwoFactorStep } from '@/modules/auth/session'
import type { Session } from '@/types/api'

/**
 * The second step of signing in: the six-digit code from Google Authenticator (or a recovery
 * code). The first time, the user scans the QR code to link the app, then keeps the recovery codes.
 */
const props = defineProps<{ step: TwoFactorStep }>()
const emit = defineEmits<{ done: []; restart: [] }>()

const { t } = useI18n()
const session = useSession()
const toast = useToast()

const code = ref('')
const error = ref('')
const submitting = ref(false)
const qr = ref('')
/** Shown once after linking the app; the session opens when the user has kept them. */
const recovery = ref<{ codes: string[]; session: Session } | null>(null)

onMounted(async () => {
  if (props.step.setup) qr.value = await QRCode.toDataURL(props.step.setup.uri, { margin: 1, width: 200 })
})

async function submit(): Promise<void> {
  submitting.value = true
  error.value = ''
  try {
    const data = await session.confirmCode(code.value.trim())
    if (data.recovery_codes?.length) {
      recovery.value = { codes: data.recovery_codes, session: data }
      return
    }
    session.enter(data)
    emit('done')
  } catch (e) {
    const invalid = validationErrors(e)
    const ended = invalid?.errors.login?.[0]
    if (ended) {
      // The attempt ended (timed out or too many wrong codes): back to the password.
      toast.error(ended)
      emit('restart')
    } else if (invalid?.errors.code?.[0]) error.value = invalid.errors.code[0]
    else toast.error(errorMessage(e, t('common.something_wrong')))
  } finally {
    submitting.value = false
    code.value = ''
  }
}

async function copyCodes(): Promise<void> {
  if (!recovery.value) return
  try {
    await navigator.clipboard.writeText(recovery.value.codes.join('\n'))
    toast.success(t('two_factor.copied'))
  } catch {
    toast.error(t('common.something_wrong'))
  }
}

function finish(): void {
  if (!recovery.value) return
  session.enter(recovery.value.session)
  emit('done')
}
</script>

<template>
  <div data-test="two-factor">
    <template v-if="recovery">
      <h1 class="text-2xl font-semibold">{{ t('two_factor.recovery_title') }}</h1>
      <p class="mt-2 text-sm text-muted">{{ t('two_factor.recovery_text') }}</p>
      <ul
        class="mt-6 grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface-muted p-4 font-mono text-sm"
        dir="ltr"
        data-test="recovery-codes"
      >
        <li v-for="c in recovery.codes" :key="c">{{ c }}</li>
      </ul>
      <div class="mt-6 flex flex-col gap-2">
        <AppButton variant="secondary" block @click="copyCodes">{{ t('two_factor.copy') }}</AppButton>
        <AppButton variant="primary" size="lg" block data-test="recovery-done" @click="finish">{{ t('two_factor.saved_them') }}</AppButton>
      </div>
    </template>

    <template v-else>
      <h1 class="text-2xl font-semibold">{{ t(step.two_factor === 'setup' ? 'two_factor.setup_title' : 'two_factor.code_title') }}</h1>
      <p class="mt-2 text-sm text-muted">{{ t(step.two_factor === 'setup' ? 'two_factor.setup_text' : 'two_factor.code_text') }}</p>

      <div v-if="step.setup" class="mt-6 flex flex-col items-center gap-3">
        <img
          v-if="qr"
          :src="qr"
          :alt="t('two_factor.qr_alt')"
          width="200"
          height="200"
          class="rounded-lg border border-border bg-white p-2"
          data-test="two-factor-qr"
        />
        <p class="text-center text-xs text-muted">{{ t('two_factor.manual') }}</p>
        <code
          class="select-all break-all rounded bg-surface-muted px-3 py-2 text-center font-mono text-sm"
          dir="ltr"
          data-test="two-factor-secret"
          >{{ step.setup.secret }}</code
        >
      </div>

      <form class="mt-6 space-y-4" novalidate @submit.prevent="submit">
        <AppInput
          v-model="code"
          :label="t('two_factor.code')"
          :hint="step.two_factor === 'code' ? t('two_factor.code_hint') : undefined"
          inputmode="numeric"
          autocomplete="one-time-code"
          dir="ltr"
          required
          autofocus
          :error="error"
          data-test="two-factor-code"
        />
        <AppButton type="submit" variant="primary" size="lg" block :loading="submitting" :disabled="code.trim().length < 6">{{
          t('two_factor.verify')
        }}</AppButton>
        <AppButton type="button" variant="ghost" block @click="emit('restart')">{{ t('two_factor.back') }}</AppButton>
      </form>
    </template>
  </div>
</template>
