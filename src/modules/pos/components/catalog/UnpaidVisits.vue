<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useFormat } from '@/composables/useFormat'
import { useLocalName } from '@/composables/useLocalName'
import { clock } from '@/modules/bookings/time'
import type { Appointment } from '@/types/api'

/** The client's visits waiting to be paid at this branch, to add to the cart. */
defineProps<{
  hasClient: boolean
  visits: Appointment[]
  timezone: string
  /** Visit lines already in the cart. */
  inCart: Set<string>
}>()

const emit = defineEmits<{ add: [visit: Appointment] }>()

const { t } = useI18n()
const format = useFormat()
const local = useLocalName()
</script>

<template>
  <div class="p-4">
    <p v-if="!hasClient" class="text-sm text-muted">{{ t('pos.choose_client_for_visits') }}</p>
    <p v-else-if="!visits.length" class="text-sm text-muted">{{ t('pos.no_unpaid_visits') }}</p>
    <ul class="flex flex-col gap-2">
      <li v-for="visit in visits" :key="visit.id" class="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
        <div class="min-w-0">
          <p class="text-sm font-medium text-ink">
            <span dir="ltr">{{ clock(visit.starts_at, timezone) }}</span> ·
            {{ (visit.lines ?? []).map((l) => local(l.service)).join(' · ') }}
          </p>
          <p class="text-xs text-muted">
            {{ visit.code }} · {{ t(`bookings.statuses.${visit.status}`) }} ·
            {{ (visit.lines ?? []).map((l) => (l.staff ? local(l.staff) : t('bookings.any_staff'))).join(', ') }}
          </p>
        </div>
        <AppButton size="sm" :disabled="(visit.lines ?? []).every((l) => inCart.has(l.id))" @click="emit('add', visit)">
          {{ t('pos.add') }} · {{ format.money(visit.total) }}
        </AppButton>
      </li>
    </ul>
  </div>
</template>
