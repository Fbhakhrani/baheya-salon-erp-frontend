<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { exitApi } from '../api'
import ExitInterviewForm from '../components/ExitInterviewForm.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { ExitInterview } from '../types'
import { usePeople } from '../util'

/** HR's exit interview for a leaving employee. */
const props = defineProps<{ id: string }>()
const { t, name } = usePeople()
const format = useFormat()
const data = ref<{ data: ExitInterview; reasons: string[]; topics: string[] } | null>(null)
onMounted(async () => (data.value = await exitApi.get(props.id)))
const save = (values: Record<string, unknown>) => exitApi.save(props.id, values)
</script>

<template>
  <div>
    <div v-if="!data" class="grid place-items-center py-20"><AppSpinner /></div>
    <template v-else>
      <PageHeader
        :title="t('hr.exit.title')"
        :subtitle="`${name(data.data.employee)} · ${t('hr.eos.last_day')} ${format.date(data.data.separation?.last_day)}${data.data.filled_by === 'employee' && data.data.status === 'completed' ? ' · ' + t('hr.exit.by_employee') : ''}`"
      >
        <template #actions>
          <StatusBadge :status="data.data.status === 'completed' ? 'completed' : 'draft'" />
          <AppButton variant="ghost" :to="{ name: 'people.settlement', params: { id } }">{{ t('common.back') }}</AppButton>
        </template>
      </PageHeader>
      <PeopleTabs />
      <p class="mb-4 text-sm text-muted">{{ t('hr.exit.confidential') }}</p>
      <ExitInterviewForm
        :interview="data.data"
        :reasons="data.reasons"
        :topics="data.topics"
        hr
        :save="save"
        @saved="(i) => (data!.data = { ...data!.data, ...i })"
      />
    </template>
  </div>
</template>
