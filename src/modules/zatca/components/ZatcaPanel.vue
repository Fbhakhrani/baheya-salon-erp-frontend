<script setup lang="ts">
import { FileCode, RefreshCw } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { zatcaApi } from '@/modules/zatca/api'
import { documentTone } from '@/modules/zatca/status'
import type { ZatcaDocument } from '@/modules/zatca/types'

/** An invoice's e-invoice: whether ZATCA accepted it, what it said, and the signed XML. */
const props = defineProps<{ invoiceId: string; code: string }>()
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const format = useFormat()

const document = ref<ZatcaDocument | null>(null)
const loaded = ref(false)
const sending = ref(false)

onMounted(async () => {
  document.value = await zatcaApi.document(props.invoiceId)
  loaded.value = true
})

async function send(): Promise<void> {
  sending.value = true
  try {
    document.value = await zatcaApi.report(props.invoiceId)
    toast.success(t(`zatca.document_status.${document.value.status}`))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    sending.value = false
  }
}

async function download(): Promise<void> {
  try {
    await zatcaApi.downloadXml(props.invoiceId, props.code)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <AppCard v-if="loaded" :title="t('zatca.e_invoice')">
    <p v-if="!document" class="text-sm text-muted">{{ t('zatca.not_signed') }}</p>
    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <AppBadge :tone="documentTone[document.status]">{{ t(`zatca.document_status.${document.status}`) }}</AppBadge>
        <AppBadge v-if="document.environment !== 'production'" tone="warning">{{
          t(`zatca.environment.${document.environment}`)
        }}</AppBadge>
      </div>
      <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        <dt class="text-muted">{{ t('zatca.counter') }}</dt>
        <dd class="tabular-nums" dir="ltr">{{ document.counter }}</dd>
        <dt class="text-muted">UUID</dt>
        <dd class="break-all" dir="ltr">{{ document.uuid }}</dd>
        <dt class="text-muted">{{ t('zatca.hash') }}</dt>
        <dd class="break-all" dir="ltr">{{ document.hash }}</dd>
        <template v-if="document.reported_at">
          <dt class="text-muted">{{ t('zatca.reported_at') }}</dt>
          <dd>{{ format.date(document.reported_at) }}</dd>
        </template>
      </dl>
      <ul v-if="document.errors.length || document.warnings.length" class="mt-3 space-y-1 text-xs" dir="ltr">
        <li v-for="message in document.errors" :key="message" class="rounded bg-danger-soft px-2 py-1 text-danger">{{ message }}</li>
        <li v-for="message in document.warnings" :key="message" class="rounded bg-warning-soft px-2 py-1 text-warning">{{ message }}</li>
      </ul>
      <div class="mt-4 flex flex-wrap gap-2">
        <AppButton size="sm" :icon="FileCode" @click="download">{{ t('zatca.download_xml') }}</AppButton>
        <AppButton
          v-if="(document.status === 'pending' || document.status === 'failed') && session.can('zatca.manage')"
          size="sm"
          :icon="RefreshCw"
          :loading="sending"
          @click="send"
          >{{ t('zatca.send_again') }}</AppButton
        >
      </div>
    </template>
  </AppCard>
</template>
