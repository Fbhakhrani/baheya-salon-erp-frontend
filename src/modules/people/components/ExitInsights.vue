<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppCard from '@/components/ui/AppCard.vue'
import { exitApi } from '../api'
import { usePeople } from '../util'

/** Why people leave: the last twelve months of exit interviews. */
const { t } = usePeople()
const data = ref<Awaited<ReturnType<typeof exitApi.summary>> | null>(null)
onMounted(async () => (data.value = await exitApi.summary()))
const top = () => Object.entries(data.value?.reasons ?? {}).slice(0, 6)
const max = () => Math.max(1, ...Object.values(data.value?.reasons ?? {}))
</script>

<template>
  <AppCard v-if="data" :title="t('hr.exit.insights')">
    <p class="mb-4 text-sm text-muted">{{ t('hr.exit.insights_hint', { count: data.count, leavers: data.leavers }) }}</p>
    <div class="grid gap-6 md:grid-cols-3">
      <div class="md:col-span-2">
        <p class="mb-2 text-xs font-medium text-muted">{{ t('hr.exit.top_reasons') }}</p>
        <p v-if="!top().length" class="text-sm text-muted">{{ t('hr.exit.no_data') }}</p>
        <ul class="space-y-2 text-sm">
          <li v-for="[reason, n] in top()" :key="reason">
            <div class="flex justify-between">
              <span>{{ t(`hr.exit.reasons.${reason}`) }}</span><span class="text-muted tabular-nums">{{ n }}</span>
            </div>
            <div class="mt-1 h-1.5 rounded-full bg-surface-muted">
              <div class="h-1.5 rounded-full bg-primary" :style="{ width: `${(n / max()) * 100}%` }" />
            </div>
          </li>
        </ul>
      </div>
      <dl class="space-y-3 text-sm">
        <div>
          <dt class="text-xs text-muted">{{ t('hr.exit.would_rejoin') }}</dt>
          <dd class="text-xl font-semibold">{{ data.would_rejoin === null ? '—' : `${data.would_rejoin}%` }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted">{{ t('hr.exit.would_recommend') }}</dt>
          <dd class="text-xl font-semibold">{{ data.would_recommend === null ? '—' : `${data.would_recommend}%` }}</dd>
        </div>
        <div v-if="data.ratings.manager !== null">
          <dt class="text-xs text-muted">{{ t('hr.exit.avg_manager') }}</dt>
          <dd class="font-semibold">{{ data.ratings.manager }} / 5</dd>
        </div>
        <div v-if="data.ratings.pay !== null">
          <dt class="text-xs text-muted">{{ t('hr.exit.avg_pay') }}</dt>
          <dd class="font-semibold">{{ data.ratings.pay }} / 5</dd>
        </div>
      </dl>
    </div>
  </AppCard>
</template>
