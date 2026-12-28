<script setup lang="ts">
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import { useFormat } from '@/composables/useFormat'
import type { Aging, AgingBucket } from '../../api'
import { useBooks } from '../../shared'

/** Aged receivables or payables on a date, by party, each opening to its open charges. */
const props = defineProps<{ aging: Aging }>()

const { t } = useI18n()
const format = useFormat()
const { local, amount } = useBooks()
const buckets: AgingBucket[] = ['current', 'd30', 'd60', 'd90', 'over90']
const open = ref(new Set<string>())
const key = (id: string | null) => id ?? ''
function toggle(id: string | null): void {
  const k = key(id)
  if (open.value.has(k)) open.value.delete(k)
  else open.value.add(k)
}
const partyLink = (id: string | null) =>
  !id
    ? null
    : props.aging.kind === 'payable'
      ? { name: 'purchasing.account', query: { supplier: id } }
      : { name: 'clients.show', params: { id } }
</script>

<template>
  <div
    class="mb-4 rounded-lg p-3 text-sm"
    :class="aging.agrees ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'"
    data-test="aging-agrees"
  >
    {{
      aging.agrees
        ? t('accounting.reports.aging_agrees', { amount: amount(aging.ledger_balance) })
        : t('accounting.reports.aging_differs', { amount: amount(aging.ledger_balance) })
    }}
  </div>
  <AppCard :padded="false">
    <p v-if="!aging.rows.length" class="p-6 text-center text-sm text-ink-soft">{{ t('accounting.reports.aging_none') }}</p>
    <div v-else class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          <tr>
            <th class="px-4 py-2.5 text-start">{{ t(`accounting.reports.aging_party_${aging.kind}`) }}</th>
            <th v-for="b in buckets" :key="b" class="px-4 py-2.5 text-end whitespace-nowrap">{{ t(`accounting.reports.aging_${b}`) }}</th>
            <th class="px-4 py-2.5 text-end">{{ t('accounting.total') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <template v-for="r in aging.rows" :key="key(r.party_id)">
            <tr class="cursor-pointer hover:bg-surface-muted/40" @click="toggle(r.party_id)">
              <td class="px-4 py-2">
                <component
                  :is="open.has(key(r.party_id)) ? ChevronDown : ChevronRight"
                  class="inline size-4 text-ink-soft rtl:-scale-x-100"
                />
                <RouterLink v-if="partyLink(r.party_id)" :to="partyLink(r.party_id)!" class="hover:underline" @click.stop>
                  <bdi>{{ local(r.name_en, r.name_ar) }}</bdi>
                </RouterLink>
                <span v-else class="text-ink-soft">{{ t('accounting.reports.aging_no_party') }}</span>
                <span v-if="Number(r.advance)" class="ms-2 text-xs text-ink-soft">
                  {{ t('accounting.reports.aging_advance', { amount: amount(r.advance) }) }}
                </span>
              </td>
              <td
                v-for="b in buckets"
                :key="b"
                class="px-4 py-2 text-end tabular-nums"
                :class="b !== 'current' && Number(r[b]) > 0 ? 'text-danger' : ''"
                dir="ltr"
              >
                {{ amount(r[b], true) }}
              </td>
              <td class="px-4 py-2 text-end font-semibold tabular-nums" dir="ltr">{{ amount(r.total) }}</td>
            </tr>
            <tr v-for="item in open.has(key(r.party_id)) ? r.items : []" :key="item.entry_id" class="bg-surface-muted/30 text-xs">
              <td class="py-1.5 ps-10 pe-4">
                <RouterLink :to="{ name: 'accounting.journal', params: { id: item.entry_id } }" class="text-primary hover:underline">{{
                  item.code
                }}</RouterLink>
                <span v-if="item.reference" class="text-ink-soft">
                  · <bdi>{{ item.reference }}</bdi></span
                >
                <span class="text-ink-soft">
                  · {{ format.date(item.date) }} ·
                  {{
                    item.days_overdue
                      ? t('accounting.reports.aging_overdue', { days: item.days_overdue })
                      : t('accounting.reports.aging_due_on', { date: format.date(item.due) })
                  }}
                </span>
              </td>
              <td v-for="b in buckets" :key="b" class="px-4 py-1.5 text-end tabular-nums" dir="ltr">
                {{ item.bucket === b ? amount(item.open) : '' }}
              </td>
              <td class="px-4 py-1.5 text-end tabular-nums" dir="ltr">{{ amount(item.open) }}</td>
            </tr>
          </template>
        </tbody>
        <tfoot class="border-t-2 border-ink font-bold">
          <tr>
            <td class="px-4 py-3">{{ t('accounting.total') }}</td>
            <td v-for="b in buckets" :key="b" class="px-4 py-3 text-end tabular-nums" dir="ltr">{{ amount(aging.totals[b], true) }}</td>
            <td class="px-4 py-3 text-end tabular-nums" dir="ltr">{{ amount(aging.totals.total) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </AppCard>
  <p class="mt-3 text-xs text-ink-soft">{{ t(`accounting.reports.aging_hint_${aging.kind}`) }}</p>
</template>
