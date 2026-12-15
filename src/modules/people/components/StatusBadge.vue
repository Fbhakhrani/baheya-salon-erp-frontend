<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import { STATUS_TONES } from '../util'

defineProps<{ status: string; prefix?: string }>()
const { t } = useI18n()
</script>

<template>
  <AppBadge :tone="STATUS_TONES[status] ?? 'neutral'">{{ t(`${prefix ?? 'hr.status'}.${status}`) }}</AppBadge>
</template>
