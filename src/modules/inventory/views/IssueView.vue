<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { errorMessage } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { quantity } from '@/modules/inventory/format'
import { issuesApi, type MaterialIssue } from '@/modules/inventory/issuesApi'
import type { StockUnit } from '@/types/api'

/** One materials issue, read only: what was given out, from which lots, and what for. */
const props = defineProps<{ id: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()

const issue = ref<MaterialIssue | null>(null)
const local = (ref: { name_en: string; name_ar: string | null } | null | undefined) =>
  ref ? (locale.value === 'ar' && ref.name_ar) || ref.name_en : ''

/** What the materials were for: the visit's service, or the department and employee. */
const purpose = computed(() => {
  const i = issue.value
  if (!i) return ''
  if (i.purpose === 'internal') return [t('issues.internal_use'), local(i.department_name), local(i.employee)].filter(Boolean).join(' · ')
  return [local(i.service), local(i.staff)].filter(Boolean).join(' · ')
})

onMounted(async () => {
  try {
    issue.value = await issuesApi.show(props.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
})
</script>

<template>
  <div>
    <div v-if="!issue" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
    <template v-else>
      <PageHeader :title="issue.code" />
      <AppCard class="mb-4">
        <dl class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt class="text-xs text-muted">{{ t('issues.what_for') }}</dt>
            <dd class="font-medium">{{ purpose || '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('bookings.branch') }}</dt>
            <dd>{{ local(issue.branch) || '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('issues.issued_on') }}</dt>
            <dd>
              {{ format.dateTime(issue.issued_at) }}<template v-if="issue.issued_by"> · {{ issue.issued_by }}</template>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">{{ t('issues.invoice') }}</dt>
            <dd>
              <RouterLink
                v-if="issue.invoice"
                :to="{ name: 'invoice', params: { id: issue.invoice.id } }"
                class="font-mono text-primary hover:underline"
                >{{ issue.invoice.code }}</RouterLink
              >
              <span v-else>—</span>
            </dd>
          </div>
        </dl>
        <p v-if="issue.status === 'cancelled'" class="mt-3 text-sm font-medium text-danger">
          {{ t('issues.cancelled') }}<template v-if="issue.cancelled_at"> · {{ format.dateTime(issue.cancelled_at) }}</template>
        </p>
        <p v-if="issue.notes" class="mt-3 text-sm text-ink-soft">{{ issue.notes }}</p>
      </AppCard>

      <AppCard :padded="false">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('issues.product') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('lots.lot') }}</th>
                <th class="px-3 py-2.5 text-end font-semibold">{{ t('issues.quantity') }}</th>
                <th class="px-5 py-2.5 text-end font-semibold">{{ t('issues.value') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="line in issue.lines" :key="line.product_id" class="border-b border-line last:border-0">
                <td class="px-5 py-2.5">
                  <RouterLink
                    :to="{ name: 'inventory.products.edit', params: { id: line.product_id } }"
                    class="font-medium hover:underline"
                    >{{ local(line) }}</RouterLink
                  >
                  <span class="block font-mono text-xs text-muted">{{ line.code }}</span>
                </td>
                <td class="px-3 py-2.5 text-xs">
                  <span v-for="lot in line.lots ?? []" :key="lot.number" class="block">
                    <bdi class="font-mono">{{ lot.number }}</bdi> · <bdi>{{ quantity(lot.quantity, line.unit as StockUnit, t) }}</bdi>
                  </span>
                  <span v-if="!line.lots?.length">—</span>
                </td>
                <td class="px-3 py-2.5 text-end" dir="ltr">{{ quantity(line.quantity, line.unit as StockUnit, t) }}</td>
                <td class="px-5 py-2.5 text-end" dir="ltr">{{ format.money(line.value) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>
    </template>
  </div>
</template>
