<script setup lang="ts">
import { ArrowLeft, Printer } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'

/** An A4 page for printing (payslips, letters, settlements, offers), with a print button above it. */
defineProps<{
  title: string
  company?: { legal_name_en: string; legal_name_ar: string | null; cr_number?: string | null } | null
  lang?: 'ar' | 'en'
}>()
const { t } = useI18n()
const print = () => window.print()
</script>

<template>
  <div class="min-h-screen bg-surface-muted py-6 print:bg-white print:py-0">
    <div class="mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3 px-4 print:hidden">
      <AppButton variant="ghost" :icon="ArrowLeft" @click="$router.back()">{{ t('common.back') }}</AppButton>
      <AppButton variant="primary" :icon="Printer" @click="print">{{ t('hr.print') }}</AppButton>
    </div>
    <article
      class="mx-auto max-w-[210mm] bg-white p-[16mm] text-[13px] leading-relaxed text-ink shadow-(--shadow-card) print:max-w-none print:p-0 print:shadow-none"
      :dir="lang ? (lang === 'ar' ? 'rtl' : 'ltr') : undefined"
      :lang="lang"
    >
      <header v-if="company" class="mb-6 flex items-start justify-between gap-6 border-b-2 border-ink pb-4">
        <div>
          <p class="text-lg font-bold">{{ lang === 'en' ? company.legal_name_en : company.legal_name_ar || company.legal_name_en }}</p>
          <p v-if="lang !== 'en' && company.legal_name_ar" class="text-xs text-muted" dir="ltr">{{ company.legal_name_en }}</p>
          <p v-if="company.cr_number" class="text-xs text-muted">CR {{ company.cr_number }}</p>
        </div>
        <h1 class="text-end text-base font-semibold">{{ title }}</h1>
      </header>
      <h1 v-else class="mb-6 text-lg font-semibold">{{ title }}</h1>
      <slot />
    </article>
  </div>
</template>
