<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { http, errorMessage } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { formErrors } from '@/modules/purchasing/shared'
import { useToast } from '@/composables/useToast'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import { useCurrencies, type Currency } from '../currency'
import { today, useBooks } from '../shared'

/**
 * Currencies and their exchange rates (how many SAR one unit is worth): the rate a new order,
 * receipt, bill or payment in that currency starts with. Every change of rate is kept. Below, the
 * month-end revaluation of what is owed in other currencies.
 */
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount } = useBooks()
const { currencies, load } = useCurrencies()
const canEdit = computed(() => session.can('accounting.manage'))
const canClose = computed(() => session.can('accounting.close'))

const loaded = ref(false)
const rates = ref<Record<string, string>>({})
const saving = ref('')
onMounted(async () => {
  await load(true)
  reset()
  loaded.value = true
  void loadRevaluations()
})
function reset(): void {
  rates.value = Object.fromEntries(currencies.value.map((c) => [c.code, c.rate]))
}

async function save(c: Currency, patch: Record<string, unknown>): Promise<void> {
  saving.value = c.code
  try {
    await http.patch(`/accounting/currencies/${c.code}`, patch)
    await load(true)
    reset()
    toast.success(t('currency.saved', { code: c.code }))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = ''
  }
}

// History of a currency's rates.
const history = ref<{ code: string; rows: { rate: string; created_at: string; user: string | null }[] } | null>(null)
async function showHistory(c: Currency): Promise<void> {
  try {
    const r = await http.get<{ data: { rate: string; created_at: string; user: string | null }[] }>(
      `/accounting/currencies/${c.code}/rates`,
    )
    history.value = { code: c.code, rows: r.data.data }
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
/** A rate as typed: 3.75, not 3.75000000. */
const rateText = (rate: string | number) => Number(rate).toLocaleString('en', { maximumFractionDigits: 8 })

// Adding a currency.
const adding = ref(false)
const draft = reactive({ code: '', name_en: '', name_ar: '', symbol: '', rate: '' })
const draftErrors = ref<Record<string, string>>({})
async function add(): Promise<void> {
  draftErrors.value = {}
  try {
    await http.post('/accounting/currencies', { ...draft, code: draft.code.toUpperCase(), symbol: draft.symbol || null })
    await load(true)
    reset()
    adding.value = false
    Object.assign(draft, { code: '', name_en: '', name_ar: '', symbol: '', rate: '' })
  } catch (error) {
    draftErrors.value = formErrors(error, t('common.something_wrong'), toast.error)
  }
}

// Month-end revaluation.
interface Revaluation {
  id: string
  code: string
  date: string
  rates: Record<string, string>
  difference: string
  status: string
  by: string | null
}
interface PreviewLine {
  supplier: { code: string; name_en: string; name_ar: string | null } | null
  currency: string
  open: string
  carried: string
  valued: string
  difference: string
}
const revaluations = ref<Revaluation[]>([])
const reval = reactive({ date: today() })
const preview = ref<{ lines: PreviewLine[]; difference: string; rates: Record<string, string> } | null>(null)
const revalErrors = ref<Record<string, string>>({})
const posting = ref(false)
async function loadRevaluations(): Promise<void> {
  revaluations.value = (await http.get<{ data: Revaluation[] }>('/accounting/fx-revaluations').catch(() => null))?.data.data ?? []
}
const foreign = computed(() => currencies.value.filter((c) => !c.is_base && c.is_active))
const revalRates = ref<Record<string, string>>({})
async function look(): Promise<void> {
  revalErrors.value = {}
  try {
    const rateBody = Object.fromEntries(Object.entries(revalRates.value).filter(([, v]) => Number(v) > 0))
    preview.value = (await http.post('/accounting/fx-revaluations/preview', { date: reval.date, rates: rateBody })).data
  } catch (error) {
    revalErrors.value = formErrors(error, t('common.something_wrong'), toast.error)
  }
}
async function post(): Promise<void> {
  posting.value = true
  try {
    const rateBody = Object.fromEntries(Object.entries(revalRates.value).filter(([, v]) => Number(v) > 0))
    await http.post('/accounting/fx-revaluations', { date: reval.date, rates: rateBody })
    toast.success(t('currency.revalued'))
    preview.value = null
    await loadRevaluations()
  } catch (error) {
    revalErrors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    posting.value = false
  }
}
async function cancel(r: Revaluation): Promise<void> {
  if (!(await ask.confirm(t('currency.cancel_confirm', { date: format.date(r.date) })))) return
  await http.post(`/accounting/fx-revaluations/${r.id}/cancel`).catch((e) => toast.error(errorMessage(e, t('common.something_wrong'))))
  await loadRevaluations()
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template #actions>
        <AppButton v-if="canEdit" @click="adding = true">{{ t('currency.add') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div class="space-y-6">
      <AppCard :title="t('currency.title')" :padded="false">
        <p class="px-5 pt-4 text-sm text-muted">{{ t('currency.intro') }}</p>
        <div v-if="!loaded" class="flex justify-center p-8"><AppSpinner /></div>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-5 py-2.5 text-start font-semibold">{{ t('currency.currency') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('currency.rate') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('currency.changed') }}</th>
                <th class="px-3 py-2.5 text-start font-semibold">{{ t('currency.status') }}</th>
                <th class="w-40" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in currencies" :key="c.code" class="border-b border-line">
                <td class="px-5 py-3">
                  <span class="font-mono font-semibold">{{ c.code }}</span>
                  <span class="ms-2">{{ local(c.name_en, c.name_ar) }}</span>
                  <AppBadge v-if="c.is_base" class="ms-2" tone="info">{{ t('currency.base') }}</AppBadge>
                </td>
                <td class="px-3 py-3">
                  <span v-if="c.is_base" class="tabular-nums">1</span>
                  <div v-else class="flex items-center gap-2">
                    <input
                      v-model="rates[c.code]"
                      type="number"
                      step="0.00000001"
                      min="0"
                      dir="ltr"
                      class="h-9 w-36 rounded-lg border border-line bg-surface px-3 text-sm tabular-nums"
                      :aria-label="t('currency.rate_label', { code: c.code })"
                      :disabled="!canEdit"
                    />
                    <span class="text-xs text-muted">SAR</span>
                    <AppButton
                      v-if="canEdit && rates[c.code] !== c.rate"
                      size="sm"
                      variant="primary"
                      :loading="saving === c.code"
                      @click="save(c, { rate: rates[c.code] })"
                    >
                      {{ t('common.save') }}
                    </AppButton>
                  </div>
                </td>
                <td class="px-3 py-3 text-xs text-muted">
                  <template v-if="c.rate_changed_at">{{ format.dateTime(c.rate_changed_at) }} · {{ c.rate_changed_by ?? '—' }}</template>
                </td>
                <td class="px-3 py-3">
                  <AppBadge :tone="c.is_active ? 'success' : 'neutral'">{{
                    c.is_active ? t('currency.active') : t('currency.off')
                  }}</AppBadge>
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-end">
                  <template v-if="!c.is_base">
                    <AppButton size="sm" variant="ghost" @click="showHistory(c)">{{ t('currency.history') }}</AppButton>
                    <AppButton v-if="canEdit" size="sm" variant="ghost" @click="save(c, { is_active: !c.is_active })">
                      {{ c.is_active ? t('currency.switch_off') : t('currency.switch_on') }}
                    </AppButton>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>

      <AppCard :title="t('currency.revaluation')">
        <p class="text-sm text-muted">{{ t('currency.revaluation_intro') }}</p>
        <div v-if="canClose" class="mt-4 flex flex-wrap items-end gap-3">
          <AppInput v-model="reval.date" type="date" :label="t('currency.month_end')" :error="revalErrors.date" />
          <AppInput
            v-for="c in foreign"
            :key="c.code"
            v-model="revalRates[c.code]"
            type="number"
            step="0.00000001"
            dir="ltr"
            :placeholder="c.rate"
            :label="t('currency.rate_label', { code: c.code })"
          />
          <AppButton @click="look">{{ t('currency.preview') }}</AppButton>
        </div>
        <div v-if="preview" class="mt-4 overflow-x-auto">
          <p v-if="!preview.lines.length" class="text-sm text-muted">{{ t('currency.nothing_to_revalue') }}</p>
          <table v-else class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="px-3 py-2 text-start font-semibold">{{ t('accounting.bills.supplier') }}</th>
                <th class="px-3 py-2 text-end font-semibold">{{ t('currency.owed') }}</th>
                <th class="px-3 py-2 text-end font-semibold">{{ t('currency.carried') }}</th>
                <th class="px-3 py-2 text-end font-semibold">{{ t('currency.valued') }}</th>
                <th class="px-3 py-2 text-end font-semibold">{{ t('currency.difference') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(l, i) in preview.lines" :key="i" class="border-b border-line">
                <td class="px-3 py-2">{{ l.supplier ? local(l.supplier.name_en, l.supplier.name_ar) : '—' }}</td>
                <td class="px-3 py-2 text-end tabular-nums">{{ amount(l.open) }} {{ l.currency }}</td>
                <td class="px-3 py-2 text-end tabular-nums">{{ amount(l.carried) }}</td>
                <td class="px-3 py-2 text-end tabular-nums">{{ amount(l.valued) }}</td>
                <td class="px-3 py-2 text-end font-medium tabular-nums" :class="Number(l.difference) > 0 ? 'text-danger' : 'text-success'">
                  {{ amount(l.difference) }}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="4" class="px-3 py-2 text-end font-semibold">
                  {{ Number(preview.difference) > 0 ? t('currency.loss') : t('currency.gain') }}
                </td>
                <td class="px-3 py-2 text-end font-semibold tabular-nums">{{ amount(Math.abs(Number(preview.difference))) }}</td>
              </tr>
            </tfoot>
          </table>
          <AppButton v-if="preview.lines.length" class="mt-3" variant="primary" :loading="posting" @click="post">{{
            t('currency.post')
          }}</AppButton>
        </div>

        <table v-if="revaluations.length" class="mt-6 w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="px-3 py-2 text-start font-semibold">{{ t('currency.done') }}</th>
              <th class="px-3 py-2 text-start font-semibold">{{ t('currency.month_end') }}</th>
              <th class="px-3 py-2 text-start font-semibold">{{ t('currency.rate') }}</th>
              <th class="px-3 py-2 text-end font-semibold">{{ t('currency.difference') }}</th>
              <th class="w-24" />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in revaluations"
              :key="r.id"
              class="border-b border-line"
              :class="r.status !== 'posted' ? 'text-muted line-through' : ''"
            >
              <td class="px-3 py-2 font-mono">{{ r.code }}</td>
              <td class="px-3 py-2">{{ format.date(r.date) }}</td>
              <td class="px-3 py-2 text-xs">
                {{
                  Object.entries(r.rates)
                    .map(([k, v]) => `${k} ${rateText(v)}`)
                    .join(' · ')
                }}
              </td>
              <td class="px-3 py-2 text-end tabular-nums">{{ amount(r.difference) }}</td>
              <td class="px-3 py-2 text-end">
                <AppButton v-if="canClose && r.status === 'posted'" size="sm" variant="ghost" @click="cancel(r)">{{
                  t('common.cancel')
                }}</AppButton>
              </td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>

    <AppDialog :open="!!history" :title="history ? t('currency.history_of', { code: history.code }) : ''" @close="history = null">
      <table v-if="history" class="w-full text-sm">
        <tbody>
          <tr v-for="(h, i) in history.rows" :key="i" class="border-b border-line">
            <td class="py-2 tabular-nums">{{ rateText(h.rate) }}</td>
            <td class="py-2 text-muted">{{ format.dateTime(h.created_at) }}</td>
            <td class="py-2 text-muted">{{ h.user ?? '—' }}</td>
          </tr>
          <tr v-if="!history.rows.length">
            <td class="py-3 text-muted">{{ t('currency.no_history') }}</td>
          </tr>
        </tbody>
      </table>
    </AppDialog>

    <AppDialog :open="adding" :title="t('currency.add')" @close="adding = false">
      <form class="grid gap-3 sm:grid-cols-2" @submit.prevent="add">
        <AppInput v-model="draft.code" :label="t('currency.code')" dir="ltr" maxlength="3" :error="draftErrors.code" required />
        <AppInput v-model="draft.symbol" :label="t('currency.symbol')" :error="draftErrors.symbol" />
        <AppInput v-model="draft.name_en" :label="t('accounting.suppliers.name_en')" :error="draftErrors.name_en" required />
        <AppInput v-model="draft.name_ar" :label="t('accounting.suppliers.name_ar')" :error="draftErrors.name_ar" required />
        <AppInput
          v-model="draft.rate"
          type="number"
          step="0.00000001"
          :label="t('currency.rate')"
          :error="draftErrors.rate"
          dir="ltr"
          required
        />
        <div class="flex items-end justify-end gap-2 sm:col-span-2">
          <AppButton @click="adding = false">{{ t('common.cancel') }}</AppButton>
          <AppButton type="submit" variant="primary">{{ t('common.save') }}</AppButton>
        </div>
      </form>
    </AppDialog>
  </div>
</template>
