<script setup lang="ts">
import { MapPin, Phone } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { http } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import type { Branch } from '@/types/api'

const { t, locale } = useI18n()
const format = useFormat()
const branches = ref<Branch[] | null>(null)
const days = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const

onMounted(async () => {
  const { data } = await http.get<{ data: Branch[] }>('/branches')
  branches.value = data.data
})
</script>

<template>
  <div>
    <PageHeader :title="t('branches.title')" />
    <div v-if="!branches" class="grid h-64 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
    <div v-else class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      <AppCard v-for="branch in branches" :key="branch.id">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="font-mono text-xs text-muted">{{ branch.code }}</p>
            <h2 class="mt-1 text-lg font-semibold">{{ locale === 'ar' ? branch.name_ar : branch.name_en }}</h2>
          </div>
          <div class="flex gap-1.5">
            <AppBadge tone="brand">{{ t(`branches.gender.${branch.gender_policy}`) }}</AppBadge>
            <AppBadge :tone="branch.is_active ? 'success' : 'neutral'">{{
              branch.is_active ? t('common.active') : t('common.inactive')
            }}</AppBadge>
          </div>
        </div>
        <ul class="mt-4 space-y-2 text-sm text-ink-soft">
          <li class="flex items-center gap-2">
            <MapPin class="size-4 text-subtle" />{{ [branch.district, branch.city].filter(Boolean).join('، ') || '—' }}
          </li>
          <li class="flex items-center gap-2">
            <Phone class="size-4 text-subtle" /><span dir="ltr">{{ format.phone(branch.phone) }}</span>
          </li>
        </ul>
        <div v-if="branch.opening_hours" class="mt-4 border-t border-line pt-4">
          <p class="mb-2 text-xs font-semibold text-muted">{{ t('branches.opening_hours') }}</p>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <template v-for="day in days" :key="day">
              <dt class="text-muted">{{ t(`days.${day}`) }}</dt>
              <dd dir="ltr" class="text-end rtl:text-start">
                {{
                  branch.opening_hours[day]
                    ? `${branch.opening_hours[day]!.open} – ${branch.opening_hours[day]!.close}`
                    : t('branches.closed')
                }}
              </dd>
            </template>
          </dl>
        </div>
      </AppCard>
    </div>
  </div>
</template>
