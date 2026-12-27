<script setup lang="ts">
import { Clock, FileCheck2, MapPin, Pencil, Phone, Plus, Scissors, Search, UserCog, Warehouse } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { branchesApi } from '@/modules/branches/api'
import type { Branch } from '@/types/api'

/** Every branch with how far it is set up, to open, edit or add one. */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()
const canManage = computed(() => session.can('branches.manage'))

const branches = ref<Branch[] | null>(null)
const query = ref('')
const showInactive = ref(false)
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const

onMounted(async () => {
  branches.value = await branchesApi.list(true)
})

const name = (b: Branch) => (locale.value === 'ar' ? b.name_ar : b.name_en) || b.name_en
const inactive = computed(() => (branches.value ?? []).filter((b) => !b.is_active).length)
const found = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return (branches.value ?? [])
    .filter((b) => showInactive.value || b.is_active)
    .filter((b) => {
      const text = `${b.code} ${b.name_en} ${b.name_ar} ${b.city ?? ''} ${b.district ?? ''} ${b.phone ?? ''}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
})

/** "10:00 – 23:00" on most days, with the days that differ. */
function hoursSummary(b: Branch): { main: string | null; others: { day: string; text: string }[] } {
  if (!b.opening_hours) return { main: null, others: [] }
  const text = (d: (typeof DAYS)[number]) => {
    const h = b.opening_hours?.[d]
    if (!h) return t('branches.closed')
    return h.open === h.close ? t('hours.all_day') : `${h.open} – ${h.close}`
  }
  const counts = new Map<string, number>()
  for (const d of DAYS) counts.set(text(d), (counts.get(text(d)) ?? 0) + 1)
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  return { main, others: DAYS.filter((d) => text(d) !== main).map((d) => ({ day: t(`hours.short.${d}`), text: text(d) })) }
}

const policyTone = (p: Branch['gender_policy']) => (p === 'ladies' ? 'brand' : p === 'gents' ? 'info' : 'neutral')
const zatcaTone = (s: string | undefined) => (s === 'active' ? 'success' : s === 'failed' ? 'danger' : 'warning')
</script>

<template>
  <div>
    <PageHeader
      :title="t('branches.title')"
      :subtitle="branches ? t('branches.count', { n: branches.filter((b) => b.is_active).length }) : undefined"
    >
      <template #actions>
        <AppButton v-if="canManage" variant="primary" :icon="Plus" :to="{ name: 'branches.create' }">{{ t('branches.new') }}</AppButton>
      </template>
    </PageHeader>

    <PageLoader v-if="!branches" />
    <template v-else>
      <div v-if="branches.length > 3 || inactive" class="mb-4 flex flex-wrap items-center gap-3">
        <div class="relative min-w-0 flex-1">
          <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            v-model="query"
            type="search"
            :aria-label="t('branches.search')"
            :placeholder="t('branches.search')"
            class="h-10 w-full rounded-lg border border-line bg-surface ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <label v-if="inactive" class="flex items-center gap-2 text-sm text-ink-soft">
          <input v-model="showInactive" type="checkbox" class="size-4 accent-primary" />
          {{ t('branches.show_inactive', { n: inactive }) }}
        </label>
      </div>

      <div class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <article
          v-for="branch in found"
          :key="branch.id"
          class="group flex cursor-pointer flex-col rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:border-line-strong hover:shadow-md"
          :class="branch.is_active ? '' : 'opacity-70'"
          @click="router.push({ name: 'branches.edit', params: { id: branch.id } })"
        >
          <header class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-mono text-xs text-muted">{{ branch.code }}</p>
              <h2 class="mt-0.5 truncate text-lg font-semibold text-ink">{{ name(branch) }}</h2>
            </div>
            <div class="flex shrink-0 flex-wrap justify-end gap-1.5">
              <AppBadge :tone="policyTone(branch.gender_policy)">{{ t(`branches.gender.${branch.gender_policy}`) }}</AppBadge>
              <AppBadge :tone="branch.is_active ? 'success' : 'neutral'">{{
                branch.is_active ? t('common.active') : t('common.inactive')
              }}</AppBadge>
            </div>
          </header>

          <ul class="mt-4 mb-4 flex-1 space-y-2 text-sm text-ink-soft">
            <li class="flex items-center gap-2">
              <MapPin class="size-4 shrink-0 text-subtle" />
              <span class="truncate">{{ [branch.district, branch.city].filter(Boolean).join('، ') || t('branches.no_address') }}</span>
            </li>
            <li class="flex items-center gap-2">
              <Phone class="size-4 shrink-0 text-subtle" />
              <span v-if="branch.phone" dir="ltr">{{ format.phone(branch.phone) }}</span>
              <span v-else class="text-subtle">{{ t('branches.no_phone') }}</span>
            </li>
            <li class="flex items-start gap-2">
              <Clock class="mt-0.5 size-4 shrink-0 text-subtle" />
              <span v-if="hoursSummary(branch).main" class="min-w-0">
                <span dir="ltr">{{ hoursSummary(branch).main }}</span>
                <span v-for="o in hoursSummary(branch).others" :key="o.day" class="block text-xs text-muted"
                  >{{ o.day }}: <span dir="ltr">{{ o.text }}</span></span
                >
              </span>
              <span v-else class="text-subtle">{{ t('branches.no_hours') }}</span>
            </li>
          </ul>

          <!-- How far it is set up -->
          <div v-if="branch.setup" class="grid grid-cols-2 gap-2 border-t border-line pt-4 text-xs">
            <span class="flex items-center gap-1.5 text-ink-soft"
              ><Scissors class="size-3.5 text-subtle" />{{ t('branches.setup.services_n', { n: branch.setup.services }) }}</span
            >
            <span class="flex items-center gap-1.5 text-ink-soft"
              ><UserCog class="size-3.5 text-subtle" />{{ t('branches.setup.staff_n', { n: branch.setup.staff }) }}</span
            >
            <span class="flex items-center gap-1.5" :class="branch.setup.warehouse ? 'text-ink-soft' : 'text-warning'"
              ><Warehouse class="size-3.5" :class="branch.setup.warehouse ? 'text-subtle' : ''" />{{
                branch.setup.warehouse ? t('branches.setup.warehouse_ok') : t('branches.setup.warehouse_missing')
              }}</span
            >
            <span class="flex items-center gap-1.5">
              <FileCheck2 class="size-3.5 text-subtle" />
              <AppBadge :tone="branch.setup.zatca ? zatcaTone(branch.setup.zatca.status) : 'neutral'">{{
                branch.setup.zatca ? t(`branches.zatca.${branch.setup.zatca.status}`) : t('branches.zatca.none')
              }}</AppBadge>
            </span>
          </div>

          <div v-if="canManage" class="mt-4 flex justify-end">
            <AppButton size="sm" :icon="Pencil" @click.stop="router.push({ name: 'branches.edit', params: { id: branch.id } })">{{
              t('common.edit')
            }}</AppButton>
          </div>
        </article>
      </div>
      <p v-if="!found.length" class="py-12 text-center text-sm text-muted">{{ t('common.no_results') }}</p>
    </template>
  </div>
</template>
