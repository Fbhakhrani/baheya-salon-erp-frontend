<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import { useFormat } from '@/composables/useFormat'
import type { LotStatus } from '@/types/api'

/** A lot's expiry date, with how near it is: expired, expiring soon, or fine. */
const props = defineProps<{ expiresOn: string; status: LotStatus; daysLeft: number }>()

const { t } = useI18n()
const format = useFormat()

const tone = computed(() => ({ expired: 'danger', expiring: 'warning', good: 'success' }) as const)
const label = computed(() =>
  props.status === 'expired'
    ? t('lots.status.expired')
    : props.status === 'expiring'
      ? props.daysLeft === 0
        ? t('lots.status.today')
        : t('lots.status.days_left', { n: props.daysLeft })
      : t('lots.status.good'),
)
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-2">
    <span class="tabular-nums">{{ format.date(expiresOn) }}</span>
    <AppBadge :tone="tone[status]">{{ label }}</AppBadge>
  </span>
</template>
