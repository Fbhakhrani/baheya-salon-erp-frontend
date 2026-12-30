<script setup lang="ts">
import { Eye, Plus, Printer, Search } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import MonthEndEntries from '../components/MonthEndEntries.vue'
import AssetCategoriesPanel from '../components/assets/AssetCategoriesPanel.vue'
import AssetFormDialog from '../components/assets/AssetFormDialog.vue'
import AssetRequestsPanel from '../components/assets/AssetRequestsPanel.vue'
import { accountingApi, type AccountRef, type AssetCategory, type CostCenter, type FixedAsset } from '../api'
import { useBooks } from '../shared'

/**
 * The asset register: furniture, salon equipment, fit-out and devices, each depreciated in equal
 * parts over its life, with where it is or who holds it. Employees' requests and the kinds of
 * assets are kept alongside; each asset opens on its own page.
 */
type DepreciationLine = { asset_id: string; code: string; name_en: string; name_ar: string | null; amount: string }
type DepreciationPreview = { date: string; lines: DepreciationLine[]; amount: string }
type Tab = 'register' | 'requests' | 'categories'

const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { local, amount } = useBooks()
const canManage = computed(() => session.can('accounting.manage'))

const tab = ref<Tab>((['register', 'requests', 'categories'] as const).find((x) => x === route.query.tab) ?? 'register')
watch(tab, (value) => void router.replace({ query: { ...route.query, tab: value } }))

const assets = ref<FixedAsset[]>([])
const accounts = ref<AccountRef[]>([])
const categories = ref<AssetCategory[]>([])
const costCenters = ref<CostCenter[]>([])
const loading = ref(true)

// Filters: what is shown of the register.
const status = ref<'active' | 'gone' | ''>('active')
const categoryId = ref('')
const search = ref('')
const shown = computed(() => {
  const q = search.value.trim().toLowerCase()
  return assets.value.filter(
    (a) =>
      (status.value === '' || (status.value === 'active' ? a.status === 'active' : a.status !== 'active')) &&
      (!categoryId.value || a.category_id === categoryId.value) &&
      (!q ||
        [a.code, a.name_en, a.name_ar, a.serial_number, a.employee?.name_en, a.employee?.name_ar].some((v) =>
          (v ?? '').toLowerCase().includes(q),
        )),
  )
})

const totals = computed(() => {
  const active = assets.value.filter((a) => a.status === 'active')
  const sum = (key: 'total_cost' | 'depreciated' | 'book_value') => active.reduce((s, a) => s + Number(a[key]), 0)
  return {
    cost: sum('total_cost'),
    depreciated: sum('depreciated'),
    book_value: sum('book_value'),
    held: active.filter((a) => a.employee_id).length,
  }
})

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = await accountingApi.fixedAssets()
    assets.value = result.data
    accounts.value = result.accounts
    categories.value = result.categories
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await load()
  costCenters.value = await accountingApi.costCenters().catch(() => [])
})

const formOpen = ref(false)
const open = (asset: FixedAsset) => router.push({ name: 'accounting.assets.show', params: { id: asset.id } })
/** Labels for the assets shown (in use), to print and stick on them. */
function printLabels(): void {
  const ids = shown.value.filter((a) => a.status === 'active').map((a) => a.id)
  if (!ids.length) return
  window.open(router.resolve({ name: 'print.asset-labels', query: { ids: ids.join(',') } }).href, '_blank')
}
/** Where it is: with an employee, or in a warehouse. */
const whereIs = (a: FixedAsset) =>
  a.employee
    ? local(a.employee.name_en, a.employee.name_ar)
    : a.warehouse
      ? local(a.warehouse.name_en, a.warehouse.name_ar)
      : (a.location ?? '')
const life = (months: number) => (months % 12 === 0 ? t('assets.years', { n: months / 12 }) : t('assets.months', { n: months }))
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')" :subtitle="t('assets.subtitle')">
      <template #actions>
        <AppButton v-if="tab === 'register'" :icon="Printer" @click="printLabels">{{ t('assets.labels.print') }}</AppButton>
        <AppButton v-if="canManage && tab === 'register'" variant="primary" :icon="Plus" @click="formOpen = true">{{
          t('assets.add')
        }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <nav class="mb-5 flex gap-1 border-b border-line text-sm">
      <button
        v-for="item in ['register', 'requests', 'categories'] as const"
        :key="item"
        type="button"
        class="-mb-px border-b-2 px-3 py-2"
        :class="tab === item ? 'border-primary font-medium text-ink' : 'border-transparent text-muted hover:text-ink'"
        @click="tab = item"
      >
        {{ t(`assets.tabs.${item}`) }}
      </button>
    </nav>

    <div v-if="tab === 'register'" class="space-y-6">
      <div class="grid gap-3 sm:grid-cols-4">
        <AppCard>
          <p class="text-xs text-muted">{{ t('assets.cost') }}</p>
          <p class="text-xl font-semibold tabular-nums" dir="ltr">{{ amount(totals.cost) }}</p>
        </AppCard>
        <AppCard>
          <p class="text-xs text-muted">{{ t('assets.depreciated') }}</p>
          <p class="text-xl font-semibold tabular-nums" dir="ltr">{{ amount(totals.depreciated) }}</p>
        </AppCard>
        <AppCard>
          <p class="text-xs text-muted">{{ t('assets.book_value') }}</p>
          <p class="text-xl font-semibold tabular-nums" dir="ltr">{{ amount(totals.book_value) }}</p>
        </AppCard>
        <AppCard>
          <p class="text-xs text-muted">{{ t('assets.held_by_staff') }}</p>
          <p class="text-xl font-semibold tabular-nums">{{ totals.held }}</p>
        </AppCard>
      </div>

      <AppCard :padded="false">
        <p class="px-5 pt-4 text-sm text-muted">{{ t('assets.intro') }}</p>
        <div class="grid gap-3 px-5 pt-3 sm:grid-cols-3">
          <AppInput v-model="search" :placeholder="t('assets.search')" :icon="Search" />
          <AppSelect
            v-model="status"
            :options="[
              { value: 'active', label: t('assets.filter.active') },
              { value: 'gone', label: t('assets.filter.gone') },
              { value: '', label: t('assets.filter.all') },
            ]"
          />
          <AppSelect
            v-model="categoryId"
            :options="[
              { value: '', label: t('assets.filter.any_category') },
              ...categories.map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) })),
            ]"
          />
        </div>
        <div v-if="loading" class="flex justify-center p-8"><AppSpinner /></div>
        <div v-else class="mt-3 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.asset') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.category') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.where') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('accounting.branch') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.in_service_on') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.life') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('assets.cost') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('assets.depreciated') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('assets.book_value') }}</th>
                <th class="w-12" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="a in shown"
                :key="a.id"
                class="cursor-pointer border-b border-line hover:bg-surface-muted"
                :class="a.status === 'active' ? '' : 'text-muted'"
                @click="open(a)"
              >
                <td class="px-4 py-2.5">
                  <span class="font-mono text-xs text-muted">{{ a.code }}</span>
                  <span class="block font-medium">{{ local(a.name_en, a.name_ar) }}</span>
                  <span v-if="a.serial_number" class="block text-xs text-muted" dir="ltr">{{ a.serial_number }}</span>
                  <AppBadge v-if="a.status === 'disposed'" tone="neutral">{{
                    t('assets.disposed_on', { date: format.date(a.disposed_on ?? '') })
                  }}</AppBadge>
                  <AppBadge v-else-if="a.status === 'returned'" tone="neutral">{{
                    t('assets.returned_on', { date: format.date(a.disposed_on ?? '') })
                  }}</AppBadge>
                </td>
                <td class="px-4 py-2.5">{{ a.category ? local(a.category.name_en, a.category.name_ar) : '' }}</td>
                <td class="px-4 py-2.5">
                  <AppBadge v-if="a.employee" tone="info">{{ whereIs(a) }}</AppBadge>
                  <span v-else>{{ whereIs(a) }}</span>
                </td>
                <td class="px-4 py-2.5">{{ a.branch ? local(a.branch.name_en, a.branch.name_ar) : '' }}</td>
                <td class="px-4 py-2.5">{{ format.date(a.in_service_on) }}</td>
                <td class="px-4 py-2.5">{{ life(a.useful_life_months) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.total_cost) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.depreciated) }}</td>
                <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ amount(a.book_value) }}</td>
                <td class="px-2 py-2.5 text-end">
                  <button
                    type="button"
                    class="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-ink"
                    :title="t('assets.view')"
                    @click.stop="open(a)"
                  >
                    <Eye class="size-4" />
                  </button>
                </td>
              </tr>
              <tr v-if="!shown.length">
                <td colspan="10" class="px-4 py-10 text-center text-ink-soft">{{ t('assets.empty') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>

      <MonthEndEntries endpoint="/accounting/depreciation-runs" texts="assets.depreciation" total-field="amount" @booked="load">
        <template #preview="{ preview }: { preview: DepreciationPreview }">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-3 py-2 text-start font-semibold">{{ t('assets.asset') }}</th>
                <th class="px-3 py-2 text-end font-semibold">{{ t('assets.depreciation.this_entry') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in preview.lines" :key="l.asset_id" class="border-b border-line">
                <td class="px-3 py-2">
                  <span class="font-mono text-xs text-muted">{{ l.code }}</span> {{ local(l.name_en, l.name_ar) }}
                </td>
                <td class="px-3 py-2 text-end tabular-nums">{{ amount(l.amount) }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td class="px-3 py-2 text-end font-semibold">{{ t('assets.depreciation.total') }}</td>
                <td class="px-3 py-2 text-end font-semibold tabular-nums">{{ amount(preview.amount) }}</td>
              </tr>
            </tfoot>
          </table>
        </template>
      </MonthEndEntries>
    </div>

    <AssetRequestsPanel v-else-if="tab === 'requests'" :assets="assets" @changed="load" />
    <AssetCategoriesPanel v-else :categories="categories" :accounts="accounts" @changed="load" />

    <AssetFormDialog
      v-model:open="formOpen"
      :asset="null"
      :categories="categories"
      :accounts="accounts"
      :cost-centers="costCenters"
      @saved="load"
    />
  </div>
</template>
