<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useBooks } from '../shared'
import MonthEndEntries from './MonthEndEntries.vue'

/**
 * The month-end provision entry: each branch's end-of-service and leave provisions brought up to
 * what is owed to its employees.
 */
type Kind = 'end_of_service' | 'leave_pay'
type Line = Record<`${Kind}` | `${Kind}_held` | `${Kind}_change`, string> & {
  branch_id: string | null
  branch: { code: string; name_en: string; name_ar: string | null } | null
}
type Preview = { date: string; lines: Line[]; change: string }

const KINDS: Kind[] = ['end_of_service', 'leave_pay']

const { t } = useI18n()
const { local, amount } = useBooks()
</script>

<template>
  <MonthEndEntries endpoint="/accounting/provision-runs" texts="accounting.provisions" total-field="change">
    <template #preview="{ preview }: { preview: Preview }">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-line text-xs text-muted">
            <th class="px-3 py-2 text-start font-semibold">{{ t('accounting.branch') }}</th>
            <template v-for="k in KINDS" :key="k">
              <th class="px-3 py-2 text-end font-semibold">{{ t(`accounting.provisions.${k}`) }}</th>
              <th class="px-3 py-2 text-end font-semibold">{{ t('accounting.provisions.held') }}</th>
              <th class="px-3 py-2 text-end font-semibold">{{ t('accounting.provisions.change') }}</th>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, i) in preview.lines" :key="i" class="border-b border-line">
            <td class="px-3 py-2">{{ l.branch ? local(l.branch.name_en, l.branch.name_ar) : t('accounting.no_branch') }}</td>
            <template v-for="k in KINDS" :key="k">
              <td class="px-3 py-2 text-end tabular-nums">{{ amount(l[k]) }}</td>
              <td class="px-3 py-2 text-end tabular-nums text-muted">{{ amount(l[`${k}_held`]) }}</td>
              <td class="px-3 py-2 text-end font-medium tabular-nums">{{ amount(l[`${k}_change`]) }}</td>
            </template>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td :colspan="KINDS.length * 3" class="px-3 py-2 text-end font-semibold">{{ t('accounting.provisions.total_change') }}</td>
            <td class="px-3 py-2 text-end font-semibold tabular-nums">{{ amount(preview.change) }}</td>
          </tr>
        </tfoot>
      </table>
    </template>
  </MonthEndEntries>
</template>
