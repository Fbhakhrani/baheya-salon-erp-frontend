<script setup lang="ts">
import { TriangleAlert } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { ADDRESS, type BranchSeller } from '@/modules/branches/composables/useBranchSeller'

/** The branch's seller details for e-invoicing: the company's, or its own, part by part. */
const props = defineProps<{ state: BranchSeller; errors: Record<string, string>; editsSeller: boolean }>()

const { t } = useI18n()
const { own, seller, company, reonboard, companyAddress } = props.state
</script>

<template>
  <AppCard id="seller" :title="t('branches.seller.title')">
    <p class="mb-4 text-sm text-muted">{{ t('branches.seller.hint') }}</p>
    <fieldset :disabled="!editsSeller" class="space-y-5">
      <div v-for="part in ['vat_number', 'cr_number'] as const" :key="part">
        <p class="mb-2 text-sm font-medium text-ink-soft">{{ t(`branches.seller.${part}`) }}</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <label
            class="flex cursor-pointer flex-col rounded-xl border p-3"
            :class="!own[part] ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'"
          >
            <input v-model="own[part]" type="radio" class="sr-only" :value="false" />
            <span class="text-sm font-medium text-ink">{{ t('branches.seller.same_as_company') }}</span>
            <span class="text-xs text-muted" dir="ltr">{{ company?.[part] || t('branches.seller.not_set') }}</span>
          </label>
          <label
            class="flex cursor-pointer flex-col rounded-xl border p-3"
            :class="own[part] ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'"
          >
            <input v-model="own[part]" type="radio" class="sr-only" :value="true" />
            <span class="text-sm font-medium text-ink">{{ t('branches.seller.own') }}</span>
            <span class="text-xs text-muted">{{ t(`branches.seller.${part}_own_hint`) }}</span>
          </label>
        </div>
        <AppInput
          v-if="own[part]"
          v-model="seller[part]"
          class="mt-2"
          :aria-label="t(`branches.seller.${part}`)"
          :placeholder="part === 'vat_number' ? '3xxxxxxxxxxxxx3' : '10 digits'"
          :error="errors[part]"
          dir="ltr"
          inputmode="numeric"
          :maxlength="part === 'vat_number' ? 15 : 10"
        />
      </div>

      <div>
        <p class="mb-2 text-sm font-medium text-ink-soft">{{ t('branches.seller.legal_name') }}</p>
        <AppCheckbox
          v-model="own.legal_name"
          :label="t('branches.seller.own_legal_name')"
          :description="t('branches.seller.company_value', { value: company?.legal_name_ar || company?.legal_name_en || '—' })"
        />
        <div v-if="own.legal_name" class="mt-2 grid gap-4 sm:grid-cols-2">
          <AppInput v-model="seller.legal_name_en" :label="t('branches.fields.name_en')" :error="errors.legal_name_en" />
          <AppInput v-model="seller.legal_name_ar" :label="t('branches.fields.name_ar')" :error="errors.legal_name_ar" dir="rtl" />
        </div>
      </div>

      <div>
        <p class="mb-2 text-sm font-medium text-ink-soft">{{ t('branches.seller.address') }}</p>
        <AppCheckbox
          v-model="own.address"
          :label="t('branches.seller.own_address')"
          :description="t('branches.seller.company_value', { value: companyAddress || '—' })"
        />
        <div v-if="own.address" class="mt-2 grid gap-4 sm:grid-cols-3">
          <AppInput
            v-for="p in ADDRESS"
            :key="p"
            v-model="seller.address[p]"
            :class="p === 'street' ? 'sm:col-span-2' : ''"
            :label="t(`branches.seller.parts.${p}`)"
            :error="errors[`national_address.${p}`]"
            :dir="['building_number', 'postal_code', 'additional_number'].includes(p) ? 'ltr' : undefined"
          />
        </div>
      </div>
    </fieldset>
    <p v-if="!editsSeller" class="mt-4 text-xs text-muted">{{ t('branches.seller.read_only') }}</p>
    <p v-if="reonboard" class="mt-4 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
      <TriangleAlert class="mt-0.5 size-4 shrink-0" />{{ t('branches.seller.reonboard') }}
    </p>
  </AppCard>
</template>
