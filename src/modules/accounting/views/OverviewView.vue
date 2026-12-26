<script setup lang="ts">
import { AlertTriangle, FilePlus2, NotebookPen } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import { accountingApi, type Overview } from '../api'
import { useBooks } from '../shared'

/** The books at a glance: cash, what is owed both ways, VAT, and profit by month. */
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const { amount } = useBooks()

const data = ref<Overview | null>(null)

onMounted(async () => {
  try {
    data.value = await accountingApi.overview()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
})

const cashTotal = computed(() => (data.value?.cash ?? []).reduce((sum, c) => sum + Number(c.balance), 0))
const widest = computed(() => Math.max(1, ...(data.value?.months ?? []).flatMap((m) => [Number(m.income), Number(m.expenses)])))
const monthName = (ym: string) =>
  new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { month: 'short', year: 'numeric' })
    .format(new Date(`${ym}-01T12:00:00`))
    .replace('Sept', 'Sep')
const cards = computed(() =>
  data.value
    ? [
        { key: 'receivable', value: data.value.receivable, hint: 'accounting.overview.receivable_hint' },
        { key: 'payable', value: data.value.payable, hint: 'accounting.overview.payable_hint' },
        { key: 'vat_due', value: data.value.vat_due, hint: 'accounting.overview.vat_due_hint' },
        { key: 'client_balances', value: data.value.client_balances, hint: 'accounting.overview.client_balances_hint' },
      ]
    : [],
)
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template v-if="session.can('accounting.manage')" #actions>
        <AppButton :icon="NotebookPen" :to="{ name: 'accounting.journal.create' }">{{ t('accounting.journals.new') }}</AppButton>
        <AppButton variant="primary" :icon="FilePlus2" :to="{ name: 'accounting.bill.create' }">{{ t('accounting.bills.new') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <PageLoader v-if="!data" />
    <template v-else>
      <div v-if="!data.entries" class="mb-4 rounded-lg border border-info/30 bg-info-soft p-4 text-sm text-info">
        {{ t('accounting.overview.empty') }}
        <RouterLink v-if="session.can('accounting.close')" :to="{ name: 'accounting.settings' }" class="font-medium underline">
          {{ t('accounting.tabs.settings') }}
        </RouterLink>
      </div>
      <div
        v-if="Math.abs(Number(data.suspense)) >= 0.01"
        class="mb-4 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-warning"
      >
        <AlertTriangle class="mt-0.5 size-4 shrink-0" />
        <span>{{ t('accounting.overview.suspense', { amount: amount(data.suspense) }) }}</span>
      </div>

      <div class="mb-4 grid gap-4 md:grid-cols-3">
        <AppCard class="md:row-span-2">
          <p class="text-xs text-ink-soft">{{ t('accounting.overview.cash') }}</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums">{{ amount(cashTotal) }}</p>
          <ul class="mt-4 divide-y divide-line text-sm">
            <li v-for="c in data.cash" :key="c.key" class="flex justify-between py-2">
              <span class="text-ink-soft">{{ t(`accounting.cash_keys.${c.key}`) }}</span>
              <span class="tabular-nums">{{ amount(c.balance) }}</span>
            </li>
          </ul>
        </AppCard>
        <AppCard v-for="c in cards" :key="c.key">
          <p class="text-xs text-ink-soft">{{ t(`accounting.overview.${c.key}`) }}</p>
          <p class="mt-1 text-xl font-semibold tabular-nums">{{ amount(c.value) }}</p>
          <p class="mt-1 text-xs text-muted">{{ t(c.hint) }}</p>
        </AppCard>
      </div>

      <div class="grid gap-4 lg:grid-cols-3">
        <AppCard :title="t('accounting.overview.profit_by_month')" class="lg:col-span-2">
          <div class="grid gap-3 text-sm">
            <div v-for="m in data.months" :key="m.month" class="grid grid-cols-[6rem_1fr_7rem] items-center gap-3">
              <span class="text-ink-soft"
                >{{ monthName(m.month) }}
                <small v-if="m.month === data.months[data.months.length - 1]?.month" class="block text-xs text-muted">{{
                  t('accounting.overview.to_date')
                }}</small></span
              >
              <div class="grid gap-1">
                <div class="h-2 rounded-full bg-success" :style="{ width: `${(Number(m.income) / widest) * 100}%` }" />
                <div class="h-2 rounded-full bg-danger/70" :style="{ width: `${(Number(m.expenses) / widest) * 100}%` }" />
              </div>
              <span class="text-end font-medium tabular-nums" :class="Number(m.profit) < 0 ? 'text-danger' : ''">{{
                amount(m.profit)
              }}</span>
            </div>
          </div>
          <div class="mt-4 flex gap-4 text-xs text-ink-soft">
            <span class="inline-flex items-center gap-1.5"
              ><span class="size-2.5 rounded-full bg-success" />{{ t('accounting.pl.income') }}</span
            >
            <span class="inline-flex items-center gap-1.5"
              ><span class="size-2.5 rounded-full bg-danger/70" />{{ t('accounting.pl.expenses') }}</span
            >
            <span class="ms-auto">{{ t('accounting.pl.profit') }}</span>
          </div>
        </AppCard>
        <AppCard :title="t('accounting.overview.books')">
          <dl class="grid gap-3 text-sm">
            <div class="flex justify-between">
              <dt class="text-ink-soft">{{ t('accounting.overview.entries') }}</dt>
              <dd class="tabular-nums">{{ format.number(data.entries) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-ink-soft">{{ t('accounting.overview.last_entry') }}</dt>
              <dd>{{ format.date(data.last_entry) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-ink-soft">{{ t('accounting.settings.start_date') }}</dt>
              <dd>{{ data.start_date ? format.date(data.start_date) : t('accounting.settings.from_beginning') }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-ink-soft">{{ t('accounting.settings.lock_date') }}</dt>
              <dd>{{ data.lock_date ? format.date(data.lock_date) : t('accounting.settings.not_locked') }}</dd>
            </div>
          </dl>
          <div class="mt-4 grid gap-2">
            <AppButton size="sm" :to="{ name: 'accounting.reports', query: { report: 'pl' } }">{{ t('accounting.reports.pl') }}</AppButton>
            <AppButton size="sm" :to="{ name: 'accounting.reports', query: { report: 'bs' } }">{{ t('accounting.reports.bs') }}</AppButton>
            <AppButton size="sm" :to="{ name: 'accounting.reports', query: { report: 'vat' } }">{{
              t('accounting.reports.vat')
            }}</AppButton>
          </div>
        </AppCard>
      </div>
    </template>
  </div>
</template>
