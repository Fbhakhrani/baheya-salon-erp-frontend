<script setup lang="ts">
import { Heart, HeartHandshake, Package, PackageCheck, UserRound } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import { useLocalName } from '@/composables/useLocalName'
import type { DeskLine, DeskVisit } from '../types'

/** A visit's services at the desk: each with its beautician (or a button to choose one) and its materials. */
defineProps<{ visit: DeskVisit; canChangeStaff: boolean; canIssue: boolean }>()
const emit = defineEmits<{ staff: [line: DeskLine]; issue: [line: DeskLine] }>()

const { t } = useI18n()
const local = useLocalName()
const materialTone = { none: 'neutral', pending: 'warning', issued: 'success' } as const
</script>

<template>
  <div>
    <div v-for="line in visit.lines" :key="line.id" class="mb-1 last:mb-0">
      <span class="font-medium text-ink">{{ local(line.service) }}</span>
      <span class="ms-1 text-xs text-muted">{{ t('bookings.duration_m', { m: line.duration_minutes }) }}</span>
      <span class="flex flex-wrap items-center gap-1.5 text-xs">
        <span v-if="line.staff" class="flex items-center gap-1 text-ink-soft">
          <span class="size-2 rounded-full" :style="{ background: line.staff.color ?? 'var(--color-primary)' }" />
          {{ local(line.staff) }}
          <Heart v-if="line.staff_requested" class="size-3 fill-brand text-brand" :aria-label="t('bookings.requested')" />
        </span>
        <button
          v-else-if="canChangeStaff"
          type="button"
          class="flex items-center gap-1 font-medium text-warning hover:underline"
          @click="emit('staff', line)"
        >
          <UserRound class="size-3" />{{ t('desk.choose_staff') }}
        </button>
        <span v-else class="text-muted">{{ t('bookings.any_staff') }}</span>
        <button
          v-if="line.materials === 'pending' && line.invoice && canIssue"
          type="button"
          class="rounded-full focus-visible:ring-2 focus-visible:ring-primary"
          :title="t('desk.issue_materials')"
          @click="emit('issue', line)"
        >
          <AppBadge tone="warning" class="cursor-pointer hover:underline"
            ><Package class="me-1 inline size-3" />{{ t('desk.materials.pending') }}</AppBadge
          >
        </button>
        <AppBadge v-else-if="line.materials !== 'none'" :tone="materialTone[line.materials]">
          <component :is="line.materials === 'issued' ? PackageCheck : Package" class="me-1 inline size-3" />{{
            t(`desk.materials.${line.materials}`)
          }}
        </AppBadge>
        <AppBadge v-if="line.compensation" tone="info" data-test="desk-compensated">
          <HeartHandshake class="me-1 inline size-3" />{{ t('desk.compensate.badge', { code: line.compensation.code }) }}
        </AppBadge>
        <span
          v-if="line.compensation?.voucher"
          class="rounded border border-line px-1.5 font-mono text-[11px] text-ink select-all"
          dir="ltr"
          :title="t('desk.compensate.voucher_code')"
          >{{ line.compensation.voucher }}</span
        >
      </span>
    </div>
  </div>
</template>
