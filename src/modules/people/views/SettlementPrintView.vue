<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { useFormat } from '@/composables/useFormat'
import { hrApi } from '../api'
import PrintSheet from '../components/PrintSheet.vue'
import SettlementFigures from '../components/SettlementFigures.vue'
import type { Settlement } from '../types'
import { usePeople } from '../util'

const props = defineProps<{ id: string }>()
const { t, name, locale } = usePeople()
const format = useFormat()
const settlement = ref<Settlement | null>(null)
onMounted(async () => (settlement.value = await hrApi.settlement(props.id)))
</script>

<template>
  <div v-if="!settlement" class="grid min-h-screen place-items-center"><AppSpinner /></div>
  <PrintSheet v-else :title="t('hr.eos.print_title')" :company="settlement.employee?.company" :lang="locale === 'ar' ? 'ar' : 'en'">
    <dl class="mb-6 grid grid-cols-2 gap-x-6 gap-y-2">
      <div>
        <dt class="text-xs text-muted">{{ t('hr.employee') }}</dt>
        <dd class="font-medium">{{ name(settlement.employee) }} · {{ settlement.employee?.code }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.id_number') }}</dt>
        <dd dir="ltr" class="text-start">{{ settlement.employee?.id_number || '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.position') }}</dt>
        <dd>{{ name(settlement.employee?.position) || '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.hired_on') }}</dt>
        <dd>{{ format.date(settlement.employee?.hired_on) }}</dd>
      </div>
    </dl>
    <SettlementFigures :settlement="settlement" />
    <p class="mt-6 text-xs text-muted">{{ t('hr.eos.legal_note') }}</p>
    <div class="mt-16 grid grid-cols-3 gap-8 text-center text-xs">
      <div class="border-t border-ink pt-2">{{ t('hr.eos.prepared_by') }}</div>
      <div class="border-t border-ink pt-2">{{ t('hr.eos.approved_by') }}</div>
      <div class="border-t border-ink pt-2">{{ t('hr.eos.employee_receipt') }}</div>
    </div>
  </PrintSheet>
</template>
