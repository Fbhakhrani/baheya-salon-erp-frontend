<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { useFormat } from '@/composables/useFormat'
import { lifecycleApi } from '../api'
import PrintSheet from '../components/PrintSheet.vue'
import type { Disciplinary } from '../types'
import { usePeople } from '../util'

/** The written notice of a penalty the employee signs for (Article 71). */
const props = defineProps<{ id: string }>()
const { t, name, locale } = usePeople()
const format = useFormat()
const penalty = ref<Disciplinary | null>(null)
onMounted(async () => (penalty.value = await lifecycleApi.penalty(props.id)))
</script>

<template>
  <div v-if="!penalty" class="grid min-h-screen place-items-center"><AppSpinner /></div>
  <PrintSheet v-else :title="t('hr.discipline.notice_title')" :lang="locale === 'ar' ? 'ar' : 'en'">
    <div class="mb-6 flex justify-between text-xs text-muted">
      <span>{{ penalty.code }}</span><span>{{ format.date(penalty.issued_on) }} — {{ format.hijri(penalty.issued_on) }}</span>
    </div>
    <dl class="mb-6 grid grid-cols-2 gap-3">
      <div>
        <dt class="text-xs text-muted">{{ t('hr.employee') }}</dt>
        <dd class="font-medium">{{ name(penalty.employee) }} · {{ penalty.employee?.code }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">{{ t('hr.position') }}</dt>
        <dd>{{ name(penalty.employee?.position) || '—' }}</dd>
      </div>
    </dl>
    <p class="mb-3">{{ t('hr.discipline.notice_intro', { date: format.date(penalty.occurred_on) }) }}</p>
    <p class="mb-3 rounded bg-surface-muted p-3 font-medium print:border print:bg-white">{{ penalty.violation }}</p>
    <p v-if="penalty.details" class="mb-3 whitespace-pre-line">{{ penalty.details }}</p>
    <p v-if="penalty.hearing_on" class="mb-3">{{ t('hr.discipline.notice_heard', { date: format.date(penalty.hearing_on) }) }}</p>
    <p class="mb-3">
      {{ t('hr.discipline.notice_decision') }} <strong>{{ t(`hr.discipline.actions.${penalty.action}`) }}</strong>
      <template v-if="penalty.days">
        — {{ t('hr.discipline.days_n', { n: Number(penalty.days) }) }} ({{ format.money(penalty.amount ?? 0) }})</template
      >.
    </p>
    <p class="mb-3 text-xs text-muted">{{ t('hr.discipline.notice_rights') }}</p>
    <div class="mt-16 grid grid-cols-2 gap-10 text-center text-xs">
      <div class="border-t border-ink pt-2">{{ t('hr.discipline.issued_by') }}</div>
      <div class="border-t border-ink pt-2">{{ t('hr.discipline.received_by') }}</div>
    </div>
  </PrintSheet>
</template>
