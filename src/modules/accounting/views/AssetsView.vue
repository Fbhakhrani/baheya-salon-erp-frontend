<script setup lang="ts">
import { Pencil, Plus, Trash2, Archive } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { purchasingApi, type PayAccount } from '@/modules/purchasing/api'
import { formErrors } from '@/modules/purchasing/shared'
import AccountingTabs from '../components/AccountingTabs.vue'
import MonthEndEntries from '../components/MonthEndEntries.vue'
import { accountingApi, type CostCenter, type FixedAsset, type FixedAssetInput } from '../api'
import { today, useBooks } from '../shared'

/**
 * The asset register: chairs, equipment, fit-out and devices, each depreciated in equal parts
 * over its life. Buying one is booked by its bill; here its cost is spread month by month.
 */
type DepreciationLine = { asset_id: string; code: string; name_en: string; name_ar: string | null; amount: string }
type DepreciationPreview = { date: string; lines: DepreciationLine[]; amount: string }

const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()
const canManage = computed(() => session.can('accounting.manage'))

const assets = ref<FixedAsset[]>([])
const accounts = ref<{ id: string; code: string; name_en: string; name_ar: string | null }[]>([])
const costCenters = ref<CostCenter[]>([])
const loading = ref(true)

const totals = computed(() => {
  const active = assets.value.filter((a) => a.status === 'active')
  const sum = (key: 'cost' | 'depreciated' | 'book_value') => active.reduce((s, a) => s + Number(a[key]), 0)
  return { cost: sum('cost'), depreciated: sum('depreciated'), book_value: sum('book_value') }
})

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = await accountingApi.fixedAssets()
    assets.value = result.data
    accounts.value = result.accounts
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await load()
  void loadBranches().catch(() => undefined)
  costCenters.value = await accountingApi.costCenters().catch(() => [])
})

// Adding or changing an asset.
const editing = ref<FixedAsset | null>(null)
const formOpen = ref(false)
const blank = (): Record<keyof FixedAssetInput, string> => ({
  name_en: '',
  name_ar: '',
  account_id: accounts.value[0]?.id ?? '',
  branch_id: '',
  cost_center_id: '',
  cost: '',
  salvage: '0',
  in_service_on: today(),
  useful_life_months: '60',
  reference: '',
  notes: '',
})
const form = reactive(blank())
const errors = ref<Record<string, string>>({})
const saving = ref(false)
/** Once depreciation is booked its cost and life are fixed (cancel those entries to change them). */
const locked = computed(() => !!editing.value && Number(editing.value.depreciated) > 0)

function start(asset: FixedAsset | null): void {
  editing.value = asset
  Object.assign(
    form,
    asset
      ? {
          name_en: asset.name_en,
          name_ar: asset.name_ar ?? '',
          account_id: asset.account_id,
          branch_id: asset.branch_id ?? '',
          cost_center_id: asset.cost_center_id ?? '',
          cost: asset.cost,
          salvage: asset.salvage,
          in_service_on: asset.in_service_on,
          useful_life_months: String(asset.useful_life_months),
          reference: asset.reference ?? '',
          notes: asset.notes ?? '',
        }
      : blank(),
  )
  errors.value = {}
  formOpen.value = true
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  // Number inputs can hand back numbers: read every field as text.
  const text = (v: string | number | null | undefined) => String(v ?? '').trim()
  try {
    await accountingApi.saveFixedAsset(
      {
        name_en: text(form.name_en),
        name_ar: text(form.name_ar) || null,
        account_id: form.account_id,
        branch_id: form.branch_id || null,
        cost_center_id: form.cost_center_id || null,
        cost: text(form.cost),
        salvage: text(form.salvage) || '0',
        in_service_on: form.in_service_on,
        useful_life_months: Number(text(form.useful_life_months)),
        reference: text(form.reference) || null,
        notes: text(form.notes) || null,
      },
      editing.value?.id,
    )
    toast.success(t('assets.saved'))
    formOpen.value = false
    await load()
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

// Disposing of an asset: thrown away, or sold for a price that is booked against what was left of its cost.
const VAT_RATE = 0.15
const disposing = ref<FixedAsset | null>(null)
const disposeOpen = ref(false)
const blankDisposal = () => ({ date: today(), sale_price: '', sale_vat: '', sale_account_id: '', branch_id: '', notes: '' })
const disposal = reactive(blankDisposal())
const disposalErrors = ref<Record<string, string>>({})
const moneyAccounts = ref<PayAccount[]>([])
const sold = computed(() => Number(disposal.sale_price) > 0)
/** Price less what is left of the cost: above 0 a gain, below a loss. */
const result = computed(() =>
  disposing.value ? Math.round((Number(disposal.sale_price || 0) - Number(disposing.value.book_value)) * 100) / 100 : 0,
)

const resultText = computed(() => {
  if (result.value === 0) return t('assets.no_gain_loss')
  return result.value < 0 ? t('assets.loss_of', { amount: amount(-result.value) }) : t('assets.gain_of', { amount: amount(result.value) })
})

// VAT is filled in at 15% of the price; set it to 0 for a sale without VAT.
watch(
  () => disposal.sale_price,
  (price) => {
    disposal.sale_vat = Number(price) > 0 ? (Math.round(Number(price) * VAT_RATE * 100) / 100).toFixed(2) : ''
  },
)

function startDisposal(asset: FixedAsset): void {
  disposing.value = asset
  Object.assign(disposal, blankDisposal())
  disposalErrors.value = {}
  disposeOpen.value = true
  if (!moneyAccounts.value.length)
    void purchasingApi
      .payAccounts()
      .then((list) => (moneyAccounts.value = list))
      .catch(() => undefined)
}

async function dispose(): Promise<void> {
  if (!disposing.value) return
  saving.value = true
  try {
    await accountingApi.disposeFixedAsset(disposing.value.id, {
      date: disposal.date,
      sale_price: sold.value ? disposal.sale_price : null,
      sale_vat: sold.value ? disposal.sale_vat || '0' : null,
      sale_account_id: sold.value ? disposal.sale_account_id || null : null,
      branch_id: disposing.value.branch ? null : disposal.branch_id || null,
      notes: disposal.notes.trim() || null,
    })
    toast.success(t('assets.disposed_done', { code: disposing.value.code }))
    disposeOpen.value = false
    await load()
  } catch (error) {
    disposalErrors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

async function remove(asset: FixedAsset): Promise<void> {
  if (!(await ask.confirm(t('assets.delete_confirm', { code: asset.code })))) return
  try {
    await accountingApi.deleteFixedAsset(asset.id)
    await load()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

const life = (months: number) => (months % 12 === 0 ? t('assets.years', { n: months / 12 }) : t('assets.months', { n: months }))
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')" :subtitle="t('assets.subtitle')">
      <template #actions>
        <AppButton v-if="canManage" variant="primary" :icon="Plus" @click="start(null)">{{ t('assets.add') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div class="space-y-6">
      <div class="grid gap-3 sm:grid-cols-3">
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
      </div>

      <AppCard :padded="false">
        <p class="px-5 pt-4 text-sm text-muted">{{ t('assets.intro') }}</p>
        <div v-if="loading" class="flex justify-center p-8"><AppSpinner /></div>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.asset') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.account') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('accounting.branch') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.in_service_on') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('assets.life') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('assets.cost') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('assets.monthly') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('assets.depreciated') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('assets.book_value') }}</th>
                <th class="w-28" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in assets" :key="a.id" class="border-b border-line" :class="a.status === 'disposed' ? 'text-muted' : ''">
                <td class="px-4 py-2.5">
                  <span class="font-mono text-xs text-muted">{{ a.code }}</span>
                  <span class="block font-medium">{{ local(a.name_en, a.name_ar) }}</span>
                  <AppBadge v-if="a.status === 'disposed'" tone="neutral">{{
                    t('assets.disposed_on', { date: format.date(a.disposed_on ?? '') })
                  }}</AppBadge>
                  <span v-if="a.status === 'disposed' && Number(a.sale_price) > 0" class="ms-1 text-xs">{{
                    t('assets.sold_for', { amount: amount(a.sale_price) })
                  }}</span>
                </td>
                <td class="px-4 py-2.5">{{ a.account ? `${a.account.code} · ${local(a.account.name_en, a.account.name_ar)}` : '' }}</td>
                <td class="px-4 py-2.5">{{ a.branch ? local(a.branch.name_en, a.branch.name_ar) : t('accounting.no_branch') }}</td>
                <td class="px-4 py-2.5">{{ format.date(a.in_service_on) }}</td>
                <td class="px-4 py-2.5">{{ life(a.useful_life_months) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.cost) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.monthly) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(a.depreciated) }}</td>
                <td class="px-4 py-2.5 text-end font-medium tabular-nums">{{ amount(a.book_value) }}</td>
                <td class="px-2 py-2.5 text-end whitespace-nowrap">
                  <template v-if="canManage && a.status === 'active'">
                    <button
                      type="button"
                      class="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-ink"
                      :title="t('common.edit')"
                      @click="start(a)"
                    >
                      <Pencil class="size-4" />
                    </button>
                    <button
                      type="button"
                      class="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-ink"
                      :title="t('assets.dispose')"
                      @click="startDisposal(a)"
                    >
                      <Archive class="size-4" />
                    </button>
                    <button
                      v-if="Number(a.depreciated) === 0"
                      type="button"
                      class="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                      :title="t('common.delete')"
                      @click="remove(a)"
                    >
                      <Trash2 class="size-4" />
                    </button>
                  </template>
                </td>
              </tr>
              <tr v-if="!assets.length">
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

    <AppDialog v-model:open="formOpen" :title="editing ? editing.code : t('assets.add')" size="lg">
      <form id="asset-form" class="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" @submit.prevent="save">
        <AppInput v-model="form.name_en" :label="t('assets.name_en')" :error="errors.name_en" required />
        <AppInput v-model="form.name_ar" :label="t('assets.name_ar')" :error="errors.name_ar" dir="rtl" />
        <AppSelect
          v-model="form.account_id"
          :label="t('assets.account')"
          :options="accounts.map((a) => ({ value: a.id, label: `${a.code} · ${local(a.name_en, a.name_ar)}` }))"
          :error="errors.account_id"
          :disabled="locked"
          required
        />
        <AppSelect
          v-model="form.branch_id"
          :label="t('accounting.branch')"
          :options="[
            { value: '', label: t('accounting.bills.pick_branch') },
            ...branches.map((b) => ({ value: b.id, label: local(b.name_en, b.name_ar) })),
          ]"
          :error="errors.branch_id"
          required
        />
        <AppSelect
          v-model="form.cost_center_id"
          :label="t('assets.cost_center')"
          :options="[{ value: '', label: '—' }, ...costCenters.map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) }))]"
          :error="errors.cost_center_id"
        />
        <AppInput
          v-model="form.in_service_on"
          type="date"
          :label="t('assets.in_service_on')"
          :error="errors.in_service_on"
          :disabled="locked"
          required
        />
        <AppInput
          v-model="form.cost"
          type="number"
          step="0.01"
          min="0.01"
          dir="ltr"
          :label="t('assets.cost')"
          :hint="t('assets.cost_hint')"
          :error="errors.cost"
          :disabled="locked"
          required
        />
        <AppInput
          v-model="form.salvage"
          type="number"
          step="0.01"
          min="0"
          dir="ltr"
          :label="t('assets.salvage')"
          :hint="t('assets.salvage_hint')"
          :error="errors.salvage"
          :disabled="locked"
        />
        <AppInput
          v-model="form.useful_life_months"
          type="number"
          step="1"
          min="1"
          max="600"
          dir="ltr"
          :label="t('assets.life_months')"
          :error="errors.useful_life_months"
          :disabled="locked"
          required
        />
        <AppInput
          v-model="form.reference"
          :label="t('assets.reference')"
          :hint="t('assets.reference_hint')"
          :error="errors.reference"
          dir="ltr"
        />
        <AppTextarea v-model="form.notes" :label="t('accounting.transfers.notes')" :error="errors.notes" class="sm:col-span-2" />
        <p v-if="locked" class="text-xs text-muted sm:col-span-2">{{ t('assets.locked') }}</p>
      </form>
      <template #footer>
        <AppButton @click="formOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" type="submit" form="asset-form" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog v-model:open="disposeOpen" :title="t('assets.dispose')">
      <template v-if="disposing">
        <p class="mb-4 text-sm text-ink-soft">
          {{ t('assets.dispose_hint', { name: local(disposing.name_en, disposing.name_ar), value: amount(disposing.book_value) }) }}
        </p>
        <form id="dispose-form" class="grid gap-4" @submit.prevent="dispose">
          <AppInput
            v-model="disposal.date"
            type="date"
            :max="today()"
            :label="t('accounting.date')"
            :error="disposalErrors.date"
            required
          />
          <AppSelect
            v-if="!disposing.branch"
            v-model="disposal.branch_id"
            :label="t('accounting.branch')"
            :options="[
              { value: '', label: t('accounting.bills.pick_branch') },
              ...branches.map((b) => ({ value: b.id, label: local(b.name_en, b.name_ar) })),
            ]"
            :error="disposalErrors.branch_id"
            required
          />
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput
              v-model="disposal.sale_price"
              type="number"
              min="0"
              step="0.01"
              :label="t('assets.sale_price')"
              :hint="t('assets.sale_price_hint')"
              :error="disposalErrors.sale_price"
              dir="ltr"
            />
            <AppInput
              v-if="sold"
              v-model="disposal.sale_vat"
              type="number"
              min="0"
              step="0.01"
              :label="t('assets.sale_vat')"
              :hint="t('assets.sale_vat_hint')"
              :error="disposalErrors.sale_vat"
              dir="ltr"
            />
          </div>
          <AppSelect
            v-if="sold"
            v-model="disposal.sale_account_id"
            :label="t('assets.sale_account')"
            :options="[
              { value: '', label: t('accounting.pick_account') },
              ...moneyAccounts.map((a) => ({ value: a.id, label: `${a.code} · ${local(a.name_en, a.name_ar)}` })),
            ]"
            :error="disposalErrors.sale_account_id"
            required
          />
          <p
            class="rounded-lg bg-surface-muted px-3 py-2 text-sm"
            :class="result < 0 ? 'text-danger' : result > 0 ? 'text-success' : 'text-ink-soft'"
          >
            {{ resultText }}
          </p>
          <AppTextarea v-model="disposal.notes" :label="t('assets.dispose_reason')" :error="disposalErrors.notes" />
        </form>
      </template>
      <template #footer>
        <AppButton @click="disposeOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="danger" type="submit" form="dispose-form" :loading="saving">{{ t('assets.dispose') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
