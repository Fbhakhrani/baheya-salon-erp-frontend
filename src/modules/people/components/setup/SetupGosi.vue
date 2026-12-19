<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormat } from '@/composables/useFormat'
import { payrollApi } from '../../api'
import { thisMonth, usePeople } from '../../util'

/** GOSI rates in force in a month, by scheme. */
const { t } = usePeople()
const format = useFormat()

const gosiMonth = ref(thisMonth())
const gosi = ref<Awaited<ReturnType<typeof payrollApi.gosiRates>> | null>(null)

async function load(): Promise<void> {
  gosi.value = await payrollApi.gosiRates(gosiMonth.value)
}
onMounted(load)
watch(gosiMonth, load)
</script>

<template>
  <AppCard :title="t('hr.setup.gosi')">
    <template #actions><AppInput v-model="gosiMonth" type="month" class="w-44" :aria-label="t('hr.month')" /></template>
    <table v-if="gosi" class="w-full text-sm">
      <thead>
        <tr class="border-b border-line text-xs text-muted">
          <th class="py-2 text-start">{{ t('hr.gosi_scheme') }}</th>
          <th class="text-end">{{ t('hr.employee_share') }}</th>
          <th class="text-end">{{ t('hr.employer_share') }}</th>
          <th class="hidden text-end sm:table-cell">{{ t('hr.breakdown') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(rate, scheme) in gosi.schemes" :key="scheme" class="border-b border-line">
          <td class="py-2">{{ t(`hr.gosi_schemes.${scheme}`) }}</td>
          <td class="text-end tabular-nums">{{ rate.employee }}%</td>
          <td class="text-end tabular-nums">{{ rate.employer }}%</td>
          <td class="hidden text-end text-xs text-muted sm:table-cell">
            {{
              Object.entries(rate.breakdown)
                .map(([k, v]) => `${t(`hr.gosi_parts.${k}`)} ${v}%`)
                .join(' · ')
            }}
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="gosi" class="mt-4 text-xs text-muted">
      {{ t('hr.gosi_hint', { min: format.money(gosi.wage_min), max: format.money(gosi.wage_max) }) }}
    </p>
  </AppCard>
</template>
