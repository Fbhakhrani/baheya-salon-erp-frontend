<script setup lang="ts">
import type { LedgerReport } from '../../api'
import { sourceRoute, useBooks } from '../../shared'
import { useFormat } from '@/composables/useFormat'
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'

/** One account's ledger: every line with its running balance, a page at a time. */
/** The page of the ledger shown. */
const page = defineModel<number>('page', { required: true })
defineProps<{ ledger: LedgerReport | null }>()

const { t } = useI18n()
const { local, amount } = useBooks()
const format = useFormat()
</script>

<template>
  <AppCard v-if="!ledger" class="text-center text-sm text-ink-soft">{{ t('accounting.reports.pick_ledger') }}</AppCard>
  <template v-else>
    <div class="mb-4 grid gap-4 sm:grid-cols-4">
      <AppCard v-for="k in ['opening', 'debit', 'credit', 'closing'] as const" :key="k">
        <p class="text-xs text-ink-soft">{{ t(`accounting.reports.ledger_${k}`) }}</p>
        <p class="mt-1 text-lg font-semibold tabular-nums">{{ amount(ledger[k]) }}</p>
      </AppCard>
    </div>
    <AppCard :padded="false">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 text-sm">
        <span class="font-medium">{{ ledger.account.code }} · {{ local(ledger.account.name_en, ledger.account.name_ar) }}</span>
        <span class="text-ink-soft">
          {{ t('accounting.reports.lines', { count: format.number(ledger.count) }) }}
          <template v-if="ledger.last_page > 1">
            ·
            <button type="button" class="px-1 disabled:opacity-40" :disabled="page <= 1" @click="page--">‹</button>
            {{ ledger.page }} / {{ ledger.last_page }}
            <button type="button" class="px-1 disabled:opacity-40" :disabled="page >= ledger.last_page" @click="page++">›</button>
          </template>
        </span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.code') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.reference') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.memo') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.party') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('accounting.debit') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('accounting.credit') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('accounting.reports.balance') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr class="bg-surface-muted/50 text-ink-soft">
              <td colspan="7" class="px-4 py-2">{{ t('accounting.reports.ledger_opening') }}</td>
              <td class="px-4 py-2 text-end tabular-nums">{{ amount(ledger.opening) }}</td>
            </tr>
            <tr v-for="r in ledger.data" :key="r.id" class="hover:bg-surface-muted/60">
              <td class="px-4 py-2 whitespace-nowrap">{{ format.date(r.date) }}</td>
              <td class="px-4 py-2 font-mono text-xs whitespace-nowrap">
                <RouterLink :to="{ name: 'accounting.journal', params: { id: r.entry_id } }" class="hover:underline">{{
                  r.code
                }}</RouterLink>
              </td>
              <td class="px-4 py-2 font-mono text-xs">
                <RouterLink
                  v-if="sourceRoute(r.source_type, r.source_id)"
                  :to="sourceRoute(r.source_type, r.source_id)!"
                  class="hover:underline"
                >
                  {{ r.reference || '—' }}
                </RouterLink>
                <span v-else>{{ r.reference || '—' }}</span>
              </td>
              <td class="max-w-xs truncate px-4 py-2">{{ r.memo || '' }}</td>
              <td class="px-4 py-2">{{ r.party ? local(r.party.en, r.party.ar) : '' }}</td>
              <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.debit, true) }}</td>
              <td class="px-4 py-2 text-end tabular-nums">{{ amount(r.credit, true) }}</td>
              <td class="px-4 py-2 text-end font-medium tabular-nums">{{ amount(r.balance) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </template>
</template>
