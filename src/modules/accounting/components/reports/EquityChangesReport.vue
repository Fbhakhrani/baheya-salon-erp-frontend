<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppCard from '@/components/ui/AppCard.vue'
import type { EquityChanges } from '../../api'
import { useBooks } from '../../shared'

/** The statement of changes in equity: each equity account from the period's start to its end. */
defineProps<{ eq: EquityChanges }>()

const { t } = useI18n()
const { local, amount } = useBooks()
const fields = ['opening', 'profit', 'added', 'withdrawn', 'closing'] as const
</script>

<template>
  <AppCard :padded="false">
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
          <tr>
            <th class="px-4 py-2.5 text-start">{{ t('accounting.account') }}</th>
            <th v-for="f in fields" :key="f" class="px-4 py-2.5 text-end">{{ t(`accounting.reports.eq_${f}`) }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="c in eq.columns" :key="c.account_id ?? 'profit'">
            <td class="px-4 py-2">
              <span v-if="c.code" class="text-ink-soft tabular-nums">{{ c.code }}</span>
              {{ c.account_id ? local(c.name_en, c.name_ar) : t('accounting.reports.eq_unretained') }}
            </td>
            <td
              v-for="f in fields"
              :key="f"
              class="px-4 py-2 text-end tabular-nums"
              :class="f === 'closing' ? 'font-semibold' : ''"
              dir="ltr"
            >
              {{ amount(f === 'withdrawn' && Number(c[f]) ? `-${c[f]}` : c[f], true) }}
            </td>
          </tr>
        </tbody>
        <tfoot class="border-t-2 border-ink font-bold">
          <tr>
            <td class="px-4 py-3">{{ t('accounting.reports.total_equity') }}</td>
            <td v-for="f in fields" :key="f" class="px-4 py-3 text-end tabular-nums" dir="ltr">
              {{ amount(f === 'withdrawn' && Number(eq.totals[f]) ? `-${eq.totals[f]}` : eq.totals[f], true) }}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </AppCard>
  <p class="mt-3 text-xs text-ink-soft">{{ t('accounting.reports.eq_hint') }}</p>
</template>
