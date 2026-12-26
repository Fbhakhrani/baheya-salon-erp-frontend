<script setup lang="ts">
import { CalendarDays, ChartColumn, ShoppingCart, Users } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { http } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { reportsApi } from '@/modules/reports/api'
import type { Paginated } from '@/types/api'

const { t, locale } = useI18n()
const session = useSession()
/** The owner, or the roles the user holds (by name), or "Staff" when none. */
const roleLabel = computed(() => {
  if (session.user?.is_owner) return t('dashboard.owner')
  const names = (session.user?.roles ?? []).map((r) => (locale.value === 'ar' ? r.ar : r.en)).filter(Boolean)
  return names.length ? names.join(locale.value === 'ar' ? '، ' : ', ') : t('dashboard.staff')
})
const format = useFormat()
const clientCount = ref<number | null>(null)
const branchCount = ref<number | null>(null)
const todaySales = ref<string | null>(null)

onMounted(async () => {
  if (session.can('clients.view')) {
    const { data } = await http.get<Paginated<unknown>>('/clients', { params: { per_page: 1 } })
    clientCount.value = data.meta.total
  }
  if (session.can('branches.view')) {
    const { data } = await http.get<{ data: unknown[] }>('/branches')
    branchCount.value = data.data.length
  }
  if (session.can('reports.view')) {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const report = await reportsApi.get('sales', { from: today, to: today })
    todaySales.value = String(report.totals.total ?? '0')
  }
})
</script>

<template>
  <div>
    <PageHeader
      :title="t('dashboard.greeting', { name: session.user?.name?.split(' ')[0] ?? '' })"
      :subtitle="session.companyName($i18n.locale)"
    />

    <div class="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
      <AppCard>
        <p class="text-sm text-muted">{{ t('dashboard.today_sales') }}</p>
        <p class="mt-2 text-3xl font-semibold">{{ todaySales !== null ? format.money(todaySales) : '—' }}</p>
      </AppCard>
      <AppCard>
        <p class="text-sm text-muted">{{ t('dashboard.clients') }}</p>
        <p class="mt-2 text-3xl font-semibold">{{ format.number(clientCount) }}</p>
      </AppCard>
      <AppCard>
        <p class="text-sm text-muted">{{ t('dashboard.branches') }}</p>
        <p class="mt-2 text-3xl font-semibold">{{ format.number(branchCount) }}</p>
      </AppCard>
      <AppCard>
        <p class="text-sm text-muted">{{ t('dashboard.role') }}</p>
        <p class="mt-2 text-xl font-semibold">{{ roleLabel }}</p>
      </AppCard>
    </div>

    <AppCard :title="t('dashboard.quick_actions')" class="mt-6">
      <div class="flex flex-wrap gap-2">
        <AppButton v-if="session.can('sales.sell')" variant="primary" :icon="ShoppingCart" :to="{ name: 'pos' }">{{
          t('nav.pos')
        }}</AppButton>
        <AppButton v-if="session.can('bookings.view')" :icon="CalendarDays" :to="{ name: 'bookings' }">{{ t('nav.bookings') }}</AppButton>
        <AppButton v-if="session.can('clients.create')" :icon="Users" :to="{ name: 'clients.create' }">{{ t('clients.new') }}</AppButton>
        <AppButton v-if="session.can('reports.view')" :icon="ChartColumn" :to="{ name: 'reports' }">{{ t('nav.reports') }}</AppButton>
      </div>
    </AppCard>
  </div>
</template>
