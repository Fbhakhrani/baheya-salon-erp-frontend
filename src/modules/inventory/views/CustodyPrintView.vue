<script setup lang="ts">
import { unitName } from '@/modules/inventory/format'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useFormat } from '@/composables/useFormat'
import PrintSheet from '@/modules/people/components/PrintSheet.vue'
import { custodyApi, type EmployeeCustody } from '../custodyApi'

/** The custody receipt an employee signs (إقرار استلام عهدة): what she holds, at what cost. */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const custody = ref<EmployeeCustody | null>(null)
onMounted(async () => (custody.value = await custodyApi.employee(props.id)))

const local = (n: { name_en: string; name_ar: string | null } | null | undefined) =>
  n ? (locale.value === 'ar' && n.name_ar) || n.name_en : '—'
const today = computed(() => format.date(new Date().toISOString()))
</script>

<template>
  <PageLoader v-if="!custody" />
  <PrintSheet v-else :title="t('custody.receipt')" :company="custody.company" :lang="locale === 'ar' ? 'ar' : 'en'">
    <dl class="mb-5 grid grid-cols-2 gap-x-8 gap-y-1.5">
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('custody.employee') }}:</dt>
        <dd class="font-medium">{{ local(custody.employee) }} ({{ custody.employee.code }})</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('custody.date') }}:</dt>
        <dd>{{ today }}</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('issues.department') }}:</dt>
        <dd>{{ local(custody.employee.department) }}</dd>
      </div>
      <div class="flex gap-2">
        <dt class="text-muted">{{ t('bookings.branch') }}:</dt>
        <dd>{{ local(custody.employee.branch) }}</dd>
      </div>
    </dl>

    <table class="mb-5 w-full border-collapse text-[12px]">
      <thead>
        <tr class="border-y-2 border-ink">
          <th class="py-1.5 text-start">#</th>
          <th class="py-1.5 text-start">{{ t('custody.item') }}</th>
          <th class="py-1.5 text-start">{{ t('custody.issued') }}</th>
          <th class="py-1.5 text-end">{{ t('custody.held') }}</th>
          <th class="py-1.5 text-end">{{ t('custody.value') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, i) in custody.held" :key="row.id" class="border-b border-line">
          <td class="py-1.5">{{ i + 1 }}</td>
          <td class="py-1.5">
            {{ local(row.product) }} <span class="font-mono text-[11px] text-muted">{{ row.product.code }}</span>
          </td>
          <td class="py-1.5">{{ format.date(row.issued_at) }} · {{ row.issue_code }}</td>
          <td class="py-1.5 text-end tabular-nums">{{ format.number(Number(row.held)) }} {{ unitName(row.product.unit, t) }}</td>
          <td class="py-1.5 text-end tabular-nums" dir="ltr">{{ format.money(row.value_held) }}</td>
        </tr>
        <tr v-if="!custody.held.length">
          <td colspan="5" class="py-4 text-center text-muted">{{ t('custody.holds_nothing') }}</td>
        </tr>
      </tbody>
      <tfoot v-if="custody.held.length">
        <tr class="border-t-2 border-ink font-semibold">
          <td colspan="4" class="py-1.5">{{ t('custody.totals.value_held') }}</td>
          <td class="py-1.5 text-end tabular-nums" dir="ltr">{{ format.money(custody.value_held) }}</td>
        </tr>
      </tfoot>
    </table>

    <p class="mb-10 leading-7">{{ t('custody.acknowledgement') }}</p>

    <div class="grid grid-cols-2 gap-12">
      <div>
        <p class="mb-10 font-medium">{{ t('custody.signed_employee') }}</p>
        <p class="border-t border-ink pt-1 text-xs text-muted">{{ local(custody.employee) }}</p>
      </div>
      <div>
        <p class="mb-10 font-medium">{{ t('custody.signed_store') }}</p>
        <p class="border-t border-ink pt-1 text-xs text-muted">{{ t('custody.name_signature') }}</p>
      </div>
    </div>
  </PrintSheet>
</template>
