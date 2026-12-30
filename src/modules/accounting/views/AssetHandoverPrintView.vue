<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useFormat } from '@/composables/useFormat'
import PrintSheet from '@/modules/people/components/PrintSheet.vue'
import { accountingApi, type FixedAssetDetail } from '../api'

/** The handover form an employee signs on receiving a company asset (إقرار استلام أصل). */
const props = defineProps<{ asset: string; movement: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const detail = ref<FixedAssetDetail | null>(null)
onMounted(async () => (detail.value = await accountingApi.fixedAsset(props.asset)))

const handover = computed(() => detail.value?.movements.find((m) => m.id === props.movement) ?? null)
const local = (n: { name_en: string; name_ar: string | null } | null | undefined) =>
  n ? (locale.value === 'ar' && n.name_ar) || n.name_en : '—'
</script>

<template>
  <PageLoader v-if="!detail" />
  <PrintSheet v-else :title="t('assets.handover.title')" :company="detail.company" :lang="locale === 'ar' ? 'ar' : 'en'">
    <dl v-if="handover" class="mb-5 grid grid-cols-2 gap-x-8 gap-y-1.5">
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('assets.holder') }}:</dt>
        <dd class="font-medium">{{ local(handover.to_employee) }} ({{ handover.to_employee?.code }})</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('accounting.date') }}:</dt>
        <dd>{{ format.date(handover.moved_on) }} · {{ handover.code }}</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('assets.handover.from') }}:</dt>
        <dd>{{ handover.from_employee ? local(handover.from_employee) : local(handover.from_warehouse) }}</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('accounting.branch') }}:</dt>
        <dd>{{ local(handover.to_branch) }}</dd>
      </div>
    </dl>

    <table class="mb-5 w-full border-collapse text-[12px]">
      <thead>
        <tr class="border-y-2 border-ink">
          <th class="py-1.5 text-start">{{ t('assets.asset') }}</th>
          <th class="py-1.5 text-start">{{ t('assets.category') }}</th>
          <th class="py-1.5 text-start">{{ t('assets.serial_number') }}</th>
          <th class="py-1.5 text-start">{{ t('assets.move.condition') }}</th>
          <th class="py-1.5 text-end">{{ t('assets.book_value') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr class="border-b border-line">
          <td class="py-1.5">
            {{ local(detail) }} <span class="font-mono text-[11px] text-muted">{{ detail.code }}</span>
          </td>
          <td class="py-1.5">{{ local(detail.category) }}</td>
          <td class="py-1.5" dir="ltr">{{ detail.serial_number || '—' }}</td>
          <td class="py-1.5">{{ handover?.condition || '—' }}</td>
          <td class="py-1.5 text-end tabular-nums" dir="ltr">{{ format.money(detail.book_value) }}</td>
        </tr>
      </tbody>
    </table>

    <p v-if="handover?.notes" class="mb-4 text-muted">{{ handover.notes }}</p>
    <p class="mb-10 leading-7">{{ t('assets.handover.acknowledgement') }}</p>

    <div class="grid grid-cols-2 gap-12">
      <div>
        <p class="mb-10 font-medium">{{ t('assets.handover.signed_employee') }}</p>
        <p class="border-t border-ink pt-1 text-muted">{{ t('assets.handover.signature_date') }}</p>
      </div>
      <div>
        <p class="mb-10 font-medium">{{ t('assets.handover.signed_company') }}</p>
        <p class="border-t border-ink pt-1 text-muted">{{ t('assets.handover.signature_date') }}</p>
      </div>
    </div>
  </PrintSheet>
</template>
