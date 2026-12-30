<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, http, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useSettings } from '@/modules/settings/store'
import type { Branch, CommissionType } from '@/types/api'

const { t, locale } = useI18n()
const toast = useToast()
const session = useSession()
const settings = useSettings()
const format = useFormat()

const loaded = ref(false)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const form = reactive<{
  commission_type: CommissionType
  commission_value: string
  vat_rate: string
  costing_include_salary: boolean
  costing_include_overheads: boolean
  inventory_issue_materials: boolean
  materials_before_done: boolean
  custody_loss_handling: 'write_off' | 'deduct' | 'choose'
  costing_hours_per_month: string
  booking_slot_minutes: number
  booking_horizon_months: number
  pay_before_start: boolean
  pos_booking_order: 'staff_first' | 'time_first'
  gift_card_months: number
  pos_require_shift: boolean
  refund_approval_limit: string
  till_blind_close: boolean
  till_tolerance: string
  till_review_all: boolean
  supplier_payments_need_request: boolean
  payment_request_threshold: string
  daily_checks_off: string[]
  till_open_hours: string
  hr_expiry_days: string
  offer_expiry_days: string
  refund_wait_hours: string
  lapsed_days: string
  assets_capitalise_min: string
  assets_charge_losses: boolean
}>({
  commission_type: 'percent',
  commission_value: '0',
  vat_rate: '15',
  costing_include_salary: false,
  costing_include_overheads: false,
  inventory_issue_materials: true,
  materials_before_done: true,
  custody_loss_handling: 'choose',
  costing_hours_per_month: '208',
  booking_slot_minutes: 15,
  booking_horizon_months: 24,
  pay_before_start: true,
  pos_booking_order: 'staff_first',
  gift_card_months: 12,
  pos_require_shift: false,
  refund_approval_limit: '0',
  till_blind_close: true,
  till_tolerance: '0',
  till_review_all: false,
  supplier_payments_need_request: false,
  payment_request_threshold: '0',
  daily_checks_off: [],
  till_open_hours: '14',
  hr_expiry_days: '30',
  offer_expiry_days: '14',
  refund_wait_hours: '24',
  lapsed_days: '60',
  assets_capitalise_min: '50',
  assets_charge_losses: false,
})

/** The daily checks, each with the number it uses (if any). */
const CHECKS = [
  { key: 'tills', setting: 'till_open_hours', unit: 'hours' },
  { key: 'shift_reviews' },
  { key: 'hr_documents', setting: 'hr_expiry_days', unit: 'days' },
  { key: 'activities' },
  { key: 'low_stock' },
  { key: 'refunds', setting: 'refund_wait_hours', unit: 'hours' },
  { key: 'expiring', setting: 'offer_expiry_days', unit: 'days' },
  { key: 'zatca' },
  { key: 'clients', setting: 'lapsed_days', unit: 'days' },
] as const

function checkOn(key: string, on: boolean): void {
  form.daily_checks_off = on ? form.daily_checks_off.filter((k) => k !== key) : [...form.daily_checks_off, key]
}

/** Branch running costs, edited here because they only matter for costing. */
const branches = ref<Branch[]>([])
const branchCosts = reactive<Record<string, { monthly_overheads: string; stations: string }>>({})
const canEditBranches = computed(() => session.can('branches.manage'))
/** The settings that guard supplier payments are changed by an owner only. */
const isOwner = computed(() => Boolean(session.user?.is_owner))

onMounted(async () => {
  const [values, branchList] = await Promise.all([settings.load(true), http.get<{ data: Branch[] }>('/branches')])
  Object.assign(form, {
    ...values,
    commission_value: String(values.commission_value),
    vat_rate: String(values.vat_rate),
    costing_hours_per_month: String(values.costing_hours_per_month),
    booking_slot_minutes: Number(values.booking_slot_minutes ?? 15),
    booking_horizon_months: Number(values.booking_horizon_months ?? 24),
    pay_before_start: values.pay_before_start ?? true,
    pos_booking_order: values.pos_booking_order ?? 'staff_first',
    gift_card_months: Number(values.gift_card_months ?? 12),
    pos_require_shift: Boolean(values.pos_require_shift ?? false),
    refund_approval_limit: String(values.refund_approval_limit ?? 0),
    till_blind_close: Boolean(values.till_blind_close ?? true),
    till_tolerance: String(values.till_tolerance ?? 0),
    till_review_all: Boolean(values.till_review_all ?? false),
    supplier_payments_need_request: Boolean(values.supplier_payments_need_request ?? false),
    payment_request_threshold: String(values.payment_request_threshold ?? 0),
    daily_checks_off: Array.isArray(values.daily_checks_off) ? values.daily_checks_off : [],
    till_open_hours: String(values.till_open_hours ?? 14),
    hr_expiry_days: String(values.hr_expiry_days ?? 30),
    offer_expiry_days: String(values.offer_expiry_days ?? 14),
    refund_wait_hours: String(values.refund_wait_hours ?? 24),
    lapsed_days: String(values.lapsed_days ?? 60),
    assets_capitalise_min: String(values.assets_capitalise_min ?? 50),
    assets_charge_losses: values.assets_charge_losses === true,
  })
  branches.value = branchList.data.data
  for (const branch of branches.value) {
    branchCosts[branch.id] = { monthly_overheads: branch.monthly_overheads ?? '', stations: branch.stations ? String(branch.stations) : '' }
  }
  loaded.value = true
})

/** Cost of one chair-minute at a branch, as the costing uses it. */
function perChairMinute(branchId: string): string | null {
  const cost = branchCosts[branchId]
  const overheads = Number(cost?.monthly_overheads)
  const stations = Number(cost?.stations)
  const minutes = Number(form.costing_hours_per_month) * 60
  if (!overheads || !stations || !minutes) return null
  return format.money(overheads / (stations * minutes))
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    await settings.save({ ...form })
    if (canEditBranches.value) {
      await Promise.all(
        branches.value
          .filter(
            (b) =>
              (b.monthly_overheads ?? '') !== branchCosts[b.id]!.monthly_overheads ||
              String(b.stations ?? '') !== branchCosts[b.id]!.stations,
          )
          .map(async (b) => {
            const cost = branchCosts[b.id]!
            const { data } = await http.patch<Branch>(`/branches/${b.id}`, {
              monthly_overheads: cost.monthly_overheads === '' ? null : cost.monthly_overheads,
              stations: cost.stations === '' ? null : Number(cost.stations),
            })
            Object.assign(b, data)
          }),
      )
    }
    toast.success(t('settings.saved'))
  } catch (error) {
    const invalid = validationErrors(error)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="t('settings.title')">
      <template #actions>
        <RouterLink
          v-if="session.user?.is_owner"
          :to="{ name: 'payment_gateways' }"
          class="text-sm font-medium text-primary hover:underline"
          >{{ t('gateways.title') }}</RouterLink
        >
        <AppButton type="submit" variant="primary" :loading="saving" :disabled="!loaded">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>

    <PageLoader v-if="!loaded" />
    <div v-else class="grid gap-6 xl:grid-cols-3">
      <AppCard :title="t('settings.commission')" class="xl:col-span-2">
        <p class="mb-4 text-sm text-ink-soft">{{ t('settings.commission_intro') }}</p>
        <div class="flex flex-wrap items-end gap-3">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('commission.type') }}</span>
            <select v-model="form.commission_type" class="h-10 rounded-lg border border-line bg-surface px-3 text-sm">
              <option value="percent">{{ t('commission.percent') }}</option>
              <option value="fixed">{{ t('commission.fixed') }}</option>
            </select>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('commission.value') }}</span>
            <span class="relative block">
              <input
                v-model="form.commission_value"
                type="number"
                min="0"
                step="0.01"
                dir="ltr"
                class="h-10 w-40 rounded-lg border bg-surface ps-3 pe-10 text-sm"
                :class="errors.commission_value ? 'border-danger' : 'border-line'"
              />
              <span class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-muted">{{
                form.commission_type === 'percent' ? '%' : t('common.sar')
              }}</span>
            </span>
          </label>
        </div>
        <p v-if="errors.commission_value" class="mt-1 text-xs text-danger">{{ errors.commission_value }}</p>
        <p class="mt-2 text-xs text-muted">{{ t('settings.commission_base') }}</p>

        <h3 class="mt-6 mb-3 text-sm font-semibold text-ink">{{ t('settings.priority_title') }}</h3>
        <ol class="grid gap-2 sm:grid-cols-3">
          <li v-for="(step, index) in ['staff', 'service', 'default']" :key="step" class="rounded-lg border border-line p-3">
            <span class="text-xs font-semibold text-muted">{{ index + 1 }}</span>
            <p class="font-medium text-ink">{{ t(`settings.priority.${step}`) }}</p>
            <p class="mt-1 text-xs text-muted">{{ t(`settings.priority.${step}_hint`) }}</p>
          </li>
        </ol>
        <p class="mt-3 text-xs text-muted">{{ t('settings.salary_only_note') }}</p>
      </AppCard>

      <AppCard :title="t('settings.tax')">
        <AppInput
          v-model="form.vat_rate"
          :label="t('settings.vat_rate')"
          type="number"
          dir="ltr"
          :hint="t('settings.vat_hint')"
          :error="errors.vat_rate"
        />
      </AppCard>

      <AppCard :title="t('settings.assets')">
        <AppInput
          v-model="form.assets_capitalise_min"
          :label="t('settings.assets_capitalise_min')"
          type="number"
          min="0"
          step="0.01"
          dir="ltr"
          :hint="t('settings.assets_capitalise_min_hint')"
          :error="errors.assets_capitalise_min"
        />
        <AppCheckbox
          v-model="form.assets_charge_losses"
          class="mt-4"
          :label="t('settings.assets_charge_losses')"
          :description="t('settings.assets_charge_losses_hint')"
        />
      </AppCard>

      <AppCard :title="t('settings.bookings')">
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('settings.slot_minutes') }}</span>
          <select v-model.number="form.booking_slot_minutes" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm">
            <option v-for="m in [5, 10, 15, 20, 30, 60]" :key="m" :value="m">{{ t('bookings.duration_m', { m }) }}</option>
          </select>
          <span class="mt-1.5 block text-xs text-muted">{{ t('settings.slot_hint') }}</span>
        </label>
        <label class="mt-4 block">
          <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('settings.booking_horizon') }}</span>
          <select v-model.number="form.booking_horizon_months" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm">
            <option v-for="m in [3, 6, 12, 18, 24, 36, 48, 60]" :key="m" :value="m">{{ t('settings.horizon_months', { n: m }) }}</option>
          </select>
          <span class="mt-1.5 block text-xs text-muted">{{ t('settings.booking_horizon_hint') }}</span>
        </label>
        <label class="mt-4 block">
          <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('settings.pos_booking_order') }}</span>
          <select v-model="form.pos_booking_order" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm">
            <option value="staff_first">{{ t('pos.booking.staff_first') }}</option>
            <option value="time_first">{{ t('pos.booking.time_first') }}</option>
          </select>
          <span class="mt-1.5 block text-xs text-muted">{{ t('settings.pos_booking_order_hint') }}</span>
        </label>
        <AppInput
          v-model.number="form.gift_card_months"
          class="mt-4"
          type="number"
          dir="ltr"
          :label="t('settings.gift_card_months')"
          :hint="t('settings.gift_card_months_hint')"
          :error="errors.gift_card_months"
        />
        <AppCheckbox
          v-model="form.pay_before_start"
          class="mt-4"
          :label="t('settings.pay_before_start')"
          :description="t('settings.pay_before_start_hint')"
        />
        <AppCheckbox
          v-model="form.pos_require_shift"
          class="mt-4"
          :label="t('settings.pos_require_shift')"
          :description="t('settings.pos_require_shift_hint')"
        />
        <div class="mt-4 max-w-xs">
          <AppInput
            v-model="form.refund_approval_limit"
            type="number"
            min="0"
            step="1"
            dir="ltr"
            :label="t('settings.refund_approval_limit')"
            :hint="t('settings.refund_approval_limit_hint')"
          />
        </div>
        <p class="mt-5 text-sm font-medium text-ink">{{ t('settings.till_title') }}</p>
        <AppCheckbox
          v-model="form.till_blind_close"
          class="mt-2"
          :label="t('settings.till_blind_close')"
          :description="t('settings.till_blind_close_hint')"
        />
        <AppCheckbox
          v-model="form.till_review_all"
          class="mt-3"
          :label="t('settings.till_review_all')"
          :description="t('settings.till_review_all_hint')"
        />
        <div class="mt-3 max-w-xs">
          <AppInput
            v-model="form.till_tolerance"
            type="number"
            min="0"
            step="0.5"
            dir="ltr"
            :label="t('settings.till_tolerance')"
            :hint="t('settings.till_tolerance_hint')"
          />
        </div>
        <p class="mt-5 text-sm font-medium text-ink">{{ t('settings.purchasing_title') }}</p>
        <p v-if="!isOwner" class="mt-1 text-xs text-ink-soft" data-test="owners-only">{{ t('settings.owners_only') }}</p>
        <AppCheckbox
          v-model="form.supplier_payments_need_request"
          class="mt-2"
          :disabled="!isOwner"
          :label="t('settings.supplier_payments_need_request')"
          :description="t('settings.supplier_payments_need_request_hint')"
        />
        <div v-if="!form.supplier_payments_need_request" class="mt-3 max-w-xs">
          <AppInput
            v-model="form.payment_request_threshold"
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            :disabled="!isOwner"
            :label="t('settings.payment_request_threshold')"
            :hint="t('settings.payment_request_threshold_hint')"
            :error="errors.payment_request_threshold"
          />
        </div>
      </AppCard>

      <AppCard :title="t('settings.daily.title')" class="xl:col-span-2">
        <p class="mb-4 text-sm text-ink-soft">{{ t('settings.daily.intro') }}</p>
        <ul class="divide-y divide-line rounded-lg border border-line">
          <li v-for="c in CHECKS" :key="c.key" class="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <AppCheckbox
              :model-value="!form.daily_checks_off.includes(c.key)"
              class="min-w-0 flex-1"
              :label="t(`settings.daily.checks.${c.key}`)"
              :description="t(`settings.daily.hints.${c.key}`)"
              @update:model-value="checkOn(c.key, $event)"
            />
            <label v-if="'setting' in c" class="flex items-center gap-2 text-sm text-ink-soft">
              <input
                v-model="form[c.setting]"
                type="number"
                min="1"
                dir="ltr"
                :disabled="form.daily_checks_off.includes(c.key)"
                class="h-9 w-20 rounded-lg border border-line bg-surface px-2 text-end text-sm disabled:opacity-50"
              />
              {{ t(`settings.daily.units.${c.unit}`) }}
            </label>
          </li>
        </ul>
      </AppCard>

      <AppCard :title="t('settings.costing')" class="xl:col-span-2">
        <p class="mb-4 text-sm text-ink-soft">{{ t('settings.costing_intro') }}</p>
        <div class="space-y-4">
          <AppCheckbox
            v-model="form.costing_include_salary"
            :label="t('settings.include_salary')"
            :description="t('settings.include_salary_hint')"
          />
          <AppCheckbox
            v-model="form.costing_include_overheads"
            :label="t('settings.include_overheads')"
            :description="t('settings.include_overheads_hint')"
          />
          <AppCheckbox
            v-model="form.inventory_issue_materials"
            :label="t('settings.issue_materials')"
            :description="t('settings.issue_materials_hint')"
          />
          <AppCheckbox
            v-if="form.inventory_issue_materials"
            v-model="form.materials_before_done"
            class="ms-7"
            :label="t('settings.materials_before_done')"
            :description="t('settings.materials_before_done_hint')"
          />
        </div>

        <fieldset class="mt-5">
          <legend class="text-sm font-medium text-ink">{{ t('settings.custody_loss') }}</legend>
          <p class="mb-2 text-xs text-muted">{{ t('settings.custody_loss_hint') }}</p>
          <div class="grid gap-2 sm:grid-cols-3">
            <label
              v-for="h in ['write_off', 'deduct', 'choose'] as const"
              :key="h"
              class="flex cursor-pointer gap-2 rounded-lg border p-3 text-sm"
              :class="form.custody_loss_handling === h ? 'border-primary bg-primary/5' : 'border-line hover:bg-surface-muted'"
            >
              <input
                v-model="form.custody_loss_handling"
                type="radio"
                name="custody_loss"
                :value="h"
                class="mt-0.5 accent-(--color-primary)"
              />
              <span>
                <span class="block font-medium">{{ t(`settings.custody_losses.${h}`) }}</span>
                <span class="block text-xs text-muted">{{ t(`settings.custody_losses.${h}_hint`) }}</span>
              </span>
            </label>
          </div>
        </fieldset>

        <div class="mt-5 max-w-xs">
          <AppInput
            v-model="form.costing_hours_per_month"
            type="number"
            min="1"
            dir="ltr"
            :label="t('settings.hours_per_month')"
            :hint="t('settings.hours_per_month_hint')"
            :error="errors.costing_hours_per_month"
          />
        </div>

        <div v-if="form.costing_include_overheads" class="mt-6">
          <h3 class="mb-1 text-sm font-semibold text-ink">{{ t('settings.branch_costs') }}</h3>
          <p class="mb-3 text-xs text-muted">{{ t('settings.branch_costs_hint') }}</p>
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-line text-xs text-muted">
                <th class="py-2 text-start font-semibold">{{ t('nav.branches') }}</th>
                <th class="py-2 text-start font-semibold">{{ t('settings.monthly_overheads') }}</th>
                <th class="py-2 text-start font-semibold">{{ t('settings.stations') }}</th>
                <th class="py-2 text-end font-semibold">{{ t('settings.per_chair_minute') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="branch in branches" :key="branch.id" class="border-b border-line last:border-0">
                <td class="py-2 pe-3">{{ locale === 'ar' ? branch.name_ar : branch.name_en }}</td>
                <td class="py-2 pe-3">
                  <input
                    v-model="branchCosts[branch.id]!.monthly_overheads"
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    :disabled="!canEditBranches"
                    class="h-9 w-36 rounded-lg border border-line px-2"
                    :aria-label="`${t('settings.monthly_overheads')} – ${branch.name_en}`"
                  />
                </td>
                <td class="py-2 pe-3">
                  <input
                    v-model="branchCosts[branch.id]!.stations"
                    type="number"
                    min="1"
                    dir="ltr"
                    :disabled="!canEditBranches"
                    class="h-9 w-20 rounded-lg border border-line px-2"
                    :aria-label="`${t('settings.stations')} – ${branch.name_en}`"
                  />
                </td>
                <td class="py-2 text-end text-muted" dir="ltr">{{ perChairMinute(branch.id) ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>
    </div>
  </form>
</template>
