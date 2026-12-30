<script setup lang="ts">
import QRCode from 'qrcode'
import { ArrowLeft, Printer } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { accountingApi, type FixedAsset } from '../api'

/**
 * Labels to stick on assets: its tag number as text and as a QR code, its name and serial
 * number. Scanning the code gives the tag number, to find the asset in the register.
 */
const props = defineProps<{ ids: string }>()
const { t, locale } = useI18n()
const labels = ref<{ asset: FixedAsset; qr: string }[] | null>(null)

onMounted(async () => {
  const wanted = new Set(props.ids.split(',').filter(Boolean))
  const assets = (await accountingApi.fixedAssets()).data.filter((a) => wanted.has(a.id))
  labels.value = await Promise.all(
    assets.map(async (asset) => ({ asset, qr: await QRCode.toDataURL(asset.code, { margin: 0, width: 160 }) })),
  )
})

const name = (a: FixedAsset) => (locale.value === 'ar' && a.name_ar) || a.name_en
const print = () => window.print()
</script>

<template>
  <PageLoader v-if="!labels" />
  <div v-else class="min-h-screen bg-surface-muted py-6 print:bg-white print:py-0">
    <div class="mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3 px-4 print:hidden">
      <AppButton variant="ghost" :icon="ArrowLeft" @click="$router.back()">{{ t('common.back') }}</AppButton>
      <span class="text-sm text-muted">{{ t('assets.labels.count', { n: labels.length }, labels.length) }}</span>
      <AppButton variant="primary" :icon="Printer" @click="print">{{ t('hr.print') }}</AppButton>
    </div>
    <div class="mx-auto grid max-w-[210mm] grid-cols-3 gap-[4mm] bg-white p-[8mm] print:p-0">
      <div v-for="l in labels" :key="l.asset.id" class="flex break-inside-avoid items-center gap-[3mm] rounded border border-ink p-[3mm]">
        <img :src="l.qr" :alt="l.asset.code" class="size-[18mm] shrink-0" />
        <div class="min-w-0 text-[10px] leading-tight">
          <p class="font-mono text-[12px] font-bold">{{ l.asset.code }}</p>
          <p class="truncate font-medium">{{ name(l.asset) }}</p>
          <p v-if="l.asset.serial_number" class="truncate" dir="ltr">S/N {{ l.asset.serial_number }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
