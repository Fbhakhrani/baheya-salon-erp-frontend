<script setup lang="ts">
import { FlaskConical, RefreshCw, ShieldCheck } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { zatcaApi } from '@/modules/zatca/api'
import { deviceState, documentTone } from '@/modules/zatca/status'
import type { Company, ZatcaBranch, ZatcaDocumentStatus, ZatcaStatus } from '@/modules/zatca/types'

/** E-invoicing set-up: the seller details ZATCA needs, onboarding each branch, and reporting. */
const { t, locale } = useI18n()
const toast = useToast()
const session = useSession()
const format = useFormat()

const status = ref<ZatcaStatus | null>(null)
const company = ref<Company | null>(null)
const canEditCompany = computed(() => session.can('settings.manage'))

interface SellerForm {
  legal_name_en: string
  legal_name_ar: string
  vat_number: string
  cr_number: string
  street: string
  building_number: string
  additional_number: string
  district: string
  city: string
  postal_code: string
}
const seller = reactive<SellerForm>({
  legal_name_en: '',
  legal_name_ar: '',
  vat_number: '',
  cr_number: '',
  street: '',
  building_number: '',
  additional_number: '',
  district: '',
  city: '',
  postal_code: '',
})
const sellerErrors = ref<Record<string, string>>({})
const savingSeller = ref(false)

const addressFields = ['street', 'building_number', 'additional_number', 'district', 'city', 'postal_code'] as const

async function load(): Promise<void> {
  const [next, owned] = await Promise.all([zatcaApi.status(), canEditCompany.value ? zatcaApi.company() : Promise.resolve(null)])
  status.value = next
  if (owned) {
    company.value = owned
    Object.assign(seller, {
      legal_name_en: owned.legal_name_en,
      legal_name_ar: owned.legal_name_ar,
      vat_number: owned.vat_number ?? '',
      cr_number: owned.cr_number ?? '',
      ...Object.fromEntries(addressFields.map((f) => [f, owned.address?.[f] ?? ''])),
    })
  }
}
onMounted(load)

/** What the first branch still lacks: the seller details are shared by every branch. */
const missing = computed<Record<string, string>>(() => status.value?.branches[0]?.missing ?? {})

async function saveSeller(): Promise<void> {
  if (!company.value) return
  savingSeller.value = true
  sellerErrors.value = {}
  try {
    const address = Object.fromEntries(addressFields.map((f) => [f, seller[f].trim() || null]))
    company.value = await zatcaApi.saveCompany(company.value.id, {
      legal_name_en: seller.legal_name_en,
      legal_name_ar: seller.legal_name_ar,
      vat_number: seller.vat_number || null,
      cr_number: seller.cr_number || null,
      address,
    })
    status.value = await zatcaApi.status()
    toast.success(t('settings.saved'))
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) {
      sellerErrors.value = Object.fromEntries(
        Object.entries(invalid.errors).map(([key, value]) => [key.replace('address.', ''), value[0] ?? '']),
      )
    } else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    savingSeller.value = false
  }
}

/** Red only after a save was refused; what ZATCA still needs shows as a hint until then. */
function fieldError(field: string): string | undefined {
  return sellerErrors.value[field] || undefined
}

function fieldHint(field: string): string | undefined {
  return missing.value[field] || undefined
}

// Onboarding one branch.
const onboarding = ref<ZatcaBranch | null>(null)
const otp = ref('')
const onboardError = ref('')
const busy = ref(false)

function startOnboarding(branch: ZatcaBranch): void {
  onboarding.value = branch
  otp.value = status.value?.fixed_otp ?? ''
  onboardError.value = ''
}

async function onboard(): Promise<void> {
  if (!onboarding.value) return
  busy.value = true
  onboardError.value = ''
  try {
    await zatcaApi.onboard(onboarding.value.id, otp.value.trim())
    toast.success(t('zatca.onboarded', { branch: branchName(onboarding.value) }))
    onboarding.value = null
    status.value = await zatcaApi.status()
  } catch (error) {
    const invalid = validationErrors(error)
    onboardError.value = invalid ? Object.values(invalid.errors).flat().join(' ') : errorMessage(error, t('common.something_wrong'))
    status.value = await zatcaApi.status()
  } finally {
    busy.value = false
  }
}

const retrying = ref<string | null>(null)
async function retry(invoiceId: string): Promise<void> {
  retrying.value = invoiceId
  try {
    const document = await zatcaApi.report(invoiceId)
    toast.success(t(`zatca.document_status.${document.status}`))
    status.value = await zatcaApi.status()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    retrying.value = null
  }
}

function branchName(branch: { name_en: string; name_ar: string }): string {
  return locale.value === 'ar' ? branch.name_ar || branch.name_en : branch.name_en
}

const statuses: ZatcaDocumentStatus[] = ['reported', 'warning', 'pending', 'rejected', 'failed']
</script>

<template>
  <div>
    <PageHeader :title="t('zatca.title')" :subtitle="t('zatca.subtitle')">
      <template #actions>
        <AppBadge v-if="status" :tone="status.environment === 'production' ? 'success' : 'warning'">
          {{ t(`zatca.environment.${status.environment}`) }}
        </AppBadge>
      </template>
    </PageHeader>

    <PageLoader v-if="!status" />
    <div v-else class="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div
        v-if="status.environment !== 'production'"
        class="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-ink"
      >
        <FlaskConical class="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        <p>{{ t(`zatca.environment_note.${status.environment}`) }}</p>
      </div>

      <AppCard :title="t('zatca.seller')">
        <p class="mb-4 text-sm text-ink-soft">{{ t('zatca.seller_intro') }}</p>
        <form v-if="company" novalidate class="grid gap-4" @submit.prevent="saveSeller">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput
              v-model="seller.legal_name_en"
              :label="t('zatca.fields.legal_name_en')"
              :error="fieldError('legal_name_en')"
              :hint="fieldHint('legal_name_en')"
              :required="!!fieldHint('legal_name_en')"
            />
            <AppInput
              v-model="seller.legal_name_ar"
              :label="t('zatca.fields.legal_name_ar')"
              dir="rtl"
              :error="fieldError('legal_name_ar')"
              :hint="fieldHint('legal_name_ar')"
              :required="!!fieldHint('legal_name_ar')"
            />
            <AppInput
              v-model="seller.vat_number"
              :label="t('zatca.fields.vat_number')"
              dir="ltr"
              inputmode="numeric"
              maxlength="15"
              :error="fieldError('vat_number')"
              :hint="fieldHint('vat_number')"
              :required="!!fieldHint('vat_number')"
            />
            <AppInput
              v-model="seller.cr_number"
              :label="t('zatca.fields.cr_number')"
              dir="ltr"
              inputmode="numeric"
              maxlength="10"
              :error="fieldError('cr_number')"
              :hint="fieldHint('cr_number')"
              :required="!!fieldHint('cr_number')"
            />
          </div>
          <h3 class="mt-2 text-sm font-semibold text-ink">{{ t('zatca.national_address') }}</h3>
          <div class="grid gap-4 sm:grid-cols-3">
            <div class="sm:col-span-2">
              <AppInput
                v-model="seller.street"
                :label="t('zatca.fields.street')"
                :error="fieldError('street')"
                :hint="fieldHint('street')"
                :required="!!fieldHint('street')"
              />
            </div>
            <AppInput
              v-model="seller.building_number"
              :label="t('zatca.fields.building_number')"
              dir="ltr"
              inputmode="numeric"
              maxlength="4"
              :error="fieldError('building_number')"
              :hint="fieldHint('building_number')"
              :required="!!fieldHint('building_number')"
            />
            <AppInput
              v-model="seller.district"
              :label="t('zatca.fields.district')"
              :error="fieldError('district')"
              :hint="fieldHint('district')"
              :required="!!fieldHint('district')"
            />
            <AppInput
              v-model="seller.city"
              :label="t('zatca.fields.city')"
              :error="fieldError('city')"
              :hint="fieldHint('city')"
              :required="!!fieldHint('city')"
            />
            <AppInput
              v-model="seller.postal_code"
              :label="t('zatca.fields.postal_code')"
              dir="ltr"
              inputmode="numeric"
              maxlength="5"
              :error="fieldError('postal_code')"
              :hint="fieldHint('postal_code')"
              :required="!!fieldHint('postal_code')"
            />
            <AppInput
              v-model="seller.additional_number"
              :label="t('zatca.fields.additional_number')"
              dir="ltr"
              inputmode="numeric"
              maxlength="4"
              :hint="fieldHint('additional_number') ?? t('zatca.optional')"
              :error="fieldError('additional_number')"
            />
          </div>
          <div class="flex justify-end">
            <AppButton type="submit" variant="primary" :loading="savingSeller">{{ t('common.save') }}</AppButton>
          </div>
        </form>
        <ul v-else-if="Object.keys(missing).length" class="list-disc space-y-1 ps-5 text-sm text-danger">
          <li v-for="(message, field) in missing" :key="field">{{ message }}</li>
        </ul>
        <p v-else class="text-sm text-success">{{ t('zatca.seller_complete') }}</p>
      </AppCard>

      <AppCard :title="t('zatca.branches')" :padded="false">
        <p class="px-5 pt-4 text-sm text-ink-soft">{{ t('zatca.branches_intro') }}</p>
        <div class="overflow-x-auto">
          <table class="mt-3 w-full text-sm">
            <thead class="border-y border-line bg-surface-muted text-start text-xs text-muted">
              <tr>
                <th class="px-5 py-2 text-start font-medium">{{ t('zatca.branch') }}</th>
                <th class="px-3 py-2 text-start font-medium">{{ t('common.status') }}</th>
                <th class="px-3 py-2 text-end font-medium">{{ t('zatca.signed_count') }}</th>
                <th class="px-3 py-2 text-start font-medium">{{ t('zatca.certificate_expires') }}</th>
                <th class="px-5 py-2"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="branch in status.branches" :key="branch.id" class="border-b border-line last:border-0">
                <td class="px-5 py-3 align-top">
                  <p class="font-medium text-ink">{{ branchName(branch) }}</p>
                  <p class="text-xs text-muted" dir="ltr">{{ branch.device?.common_name ?? branch.code }}</p>
                  <p v-if="branch.seller" class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                    <span dir="ltr">{{ t('zatca.vat_short') }} {{ branch.seller.vat_number || '—' }}</span>
                    <AppBadge v-if="branch.seller.own.vat_number" tone="info">{{ t('zatca.own') }}</AppBadge>
                    <span class="text-subtle">·</span>
                    <span dir="ltr">{{ t('zatca.cr_short') }} {{ branch.seller.cr_number || '—' }}</span>
                    <AppBadge v-if="branch.seller.own.cr_number" tone="info">{{ t('zatca.own') }}</AppBadge>
                  </p>
                  <ul v-if="Object.keys(branch.missing).length" class="mt-1 list-disc ps-4 text-xs text-danger">
                    <li v-for="(message, field) in branch.missing" :key="field">{{ message }}</li>
                  </ul>
                  <RouterLink
                    v-if="session.can('branches.view')"
                    :to="{ name: 'branches.edit', params: { id: branch.id }, hash: '#seller' }"
                    class="mt-1 inline-block text-xs text-primary hover:underline"
                    >{{ t('zatca.branch_seller_link') }}</RouterLink
                  >
                </td>
                <td class="px-3 py-3 align-top">
                  <AppBadge :tone="deviceState(branch.device).tone">{{
                    t(`zatca.device_status.${deviceState(branch.device).key}`)
                  }}</AppBadge>
                  <p v-if="branch.device?.last_error" class="mt-1 max-w-sm text-xs text-danger">{{ branch.device.last_error }}</p>
                </td>
                <td class="px-3 py-3 text-end align-top tabular-nums">{{ branch.device?.active ? branch.device.counter : '—' }}</td>
                <td class="px-3 py-3 align-top">{{ format.date(branch.device?.certificate_expires_at) || '—' }}</td>
                <td class="px-5 py-3 text-end align-top">
                  <AppButton
                    size="sm"
                    :variant="branch.device?.active ? 'secondary' : 'primary'"
                    :icon="ShieldCheck"
                    :disabled="Object.keys(branch.missing).length > 0"
                    :title="Object.keys(branch.missing).length ? t('zatca.complete_seller_first') : undefined"
                    @click="startOnboarding(branch)"
                    >{{ branch.device?.active ? t('zatca.renew') : t('zatca.onboard') }}</AppButton
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>

      <AppCard :title="t('zatca.reporting')">
        <div class="flex flex-wrap gap-2">
          <AppBadge v-for="s in statuses" :key="s" :tone="status.counts[s] ? documentTone[s] : 'neutral'">
            {{ t(`zatca.document_status.${s}`) }}: {{ status.counts[s] }}
          </AppBadge>
        </div>
        <p class="mt-3 text-xs text-muted">{{ t('zatca.reporting_intro') }}</p>

        <ul v-if="status.problems.length" class="mt-4 divide-y divide-line rounded-lg border border-line">
          <li v-for="doc in status.problems" :key="doc.id" class="flex flex-wrap items-start gap-3 px-4 py-3 text-sm">
            <div class="min-w-0 flex-1">
              <RouterLink
                v-if="doc.invoice"
                :to="{ name: 'invoice', params: { id: doc.invoice.id } }"
                class="font-medium text-ink hover:underline"
                dir="ltr"
                >{{ doc.invoice.code }}</RouterLink
              >
              <span class="ms-2 text-xs text-muted">{{ format.date(doc.created_at) }}</span>
              <p
                v-for="message in [...doc.errors, ...doc.warnings].slice(0, 2)"
                :key="message"
                class="mt-1 text-xs text-ink-soft"
                dir="ltr"
              >
                {{ message }}
              </p>
            </div>
            <AppBadge :tone="documentTone[doc.status]">{{ t(`zatca.document_status.${doc.status}`) }}</AppBadge>
            <AppButton
              v-if="doc.status === 'pending' || doc.status === 'failed'"
              size="sm"
              :icon="RefreshCw"
              :loading="retrying === doc.invoice_id"
              @click="retry(doc.invoice_id)"
              >{{ t('zatca.send_again') }}</AppButton
            >
          </li>
        </ul>
        <p v-else class="mt-4 text-sm text-muted">{{ t('zatca.no_problems') }}</p>
      </AppCard>
    </div>

    <AppDialog
      :open="onboarding !== null"
      :title="t('zatca.onboard_title', { branch: onboarding ? branchName(onboarding) : '' })"
      @update:open="(open: boolean) => !open && (onboarding = null)"
    >
      <ol class="mb-4 list-decimal space-y-1.5 ps-5 text-sm text-ink-soft">
        <li>{{ t('zatca.onboard_steps.portal') }}</li>
        <li>{{ t('zatca.onboard_steps.otp') }}</li>
        <li>{{ t('zatca.onboard_steps.checks') }}</li>
      </ol>
      <AppInput
        v-model="otp"
        :label="t('zatca.otp')"
        dir="ltr"
        inputmode="numeric"
        maxlength="6"
        autocomplete="one-time-code"
        :hint="status?.fixed_otp ? t('zatca.sandbox_otp', { otp: status.fixed_otp }) : t('zatca.otp_hint')"
      />
      <p v-if="onboardError" class="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ onboardError }}</p>
      <template #footer>
        <AppButton @click="onboarding = null">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="busy" :disabled="!/^\d{6}$/.test(otp.trim())" @click="onboard">{{
          t('zatca.onboard')
        }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
