<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { exitApi } from '../api'
import ExitInterviewForm from '../components/ExitInterviewForm.vue'
import type { ExitInterview } from '../types'
import { usePeople } from '../util'

/** The leaver fills in the exit interview themselves. */
const { t } = usePeople()
const data = ref<{ data: ExitInterview | null; reasons: string[]; topics: string[] } | null>(null)
onMounted(async () => (data.value = await exitApi.mine()))
</script>

<template>
  <div>
    <PageHeader :title="t('hr.exit.title')" :subtitle="t('hr.exit.my_hint')" />
    <div v-if="!data" class="grid place-items-center py-20"><AppSpinner /></div>
    <AppCard v-else-if="!data.data"
      ><p class="text-sm text-muted">{{ t('hr.exit.not_leaving') }}</p></AppCard
    >
    <ExitInterviewForm
      v-else
      :interview="data.data"
      :reasons="data.reasons"
      :topics="data.topics"
      :save="exitApi.saveMine"
      @saved="(i) => (data!.data = { ...data!.data!, ...i })"
    />
  </div>
</template>
