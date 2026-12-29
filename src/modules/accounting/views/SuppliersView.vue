<script setup lang="ts">
import { useCurrencies } from '@/modules/accounting/currency'
import SortButton from '@/components/ui/SortButton.vue'
import ChatterButton from '@/modules/chatter/ChatterButton.vue'
import { Plus, ReceiptText, Search } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import AccountSelect from '../components/AccountSelect.vue'
import { accountingApi, PAYMENT_LIMITS, type Account, type Paged, type Supplier } from '../api'
import { fieldErrors, useBooks } from '../shared'

/** The salon's suppliers, with what is still owed to each. */
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const { local, amount } = useBooks()
const { currencies } = useCurrencies()
const canManage = computed(() => session.can('accounting.manage'))

const filters = reactive({ q: '', all: false, sort: '' })
const page = ref<Paged<Supplier> | null>(null)
const loading = ref(false)
const perPage = ref(50)
const accounts = ref<Account[]>([])

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await accountingApi.suppliers({
      q: filters.q,
      all: filters.all ? 1 : undefined,
      sort: filters.sort || undefined,
      page: pageNo,
      per_page: perPage.value,
    })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
watch(filters, () => load())
onMounted(async () => {
  void load()
  accounts.value = await accountingApi.accounts().catch(() => [])
})

const open = ref(false)
const editing = ref<Supplier | null>(null)
const empty = {
  name_en: '',
  name_ar: '',
  vat_number: '',
  cr_number: '',
  mobile: '',
  email: '',
  address: '',
  default_account_id: null as string | null,
  payment_days: '30',
  currency: 'SAR',
  notes: '',
  is_active: true,
  limit_daily: '',
  limit_weekly: '',
  limit_monthly: '',
  limit_yearly: '',
}
const form = reactive({ ...empty })
/** Payment limits guard against split payments: an owner sets them, others see them. */
const isOwner = computed(() => Boolean(session.user?.is_owner))
const limitKey = (period: (typeof PAYMENT_LIMITS)[number]) => `limit_${period}` as const
const errors = ref<Record<string, string>>({})
const saving = ref(false)

function edit(supplier: Supplier | null): void {
  editing.value = supplier
  errors.value = {}
  Object.assign(form, { ...empty })
  if (supplier) {
    Object.assign(form, {
      ...Object.fromEntries(
        Object.keys(empty).map((k) => [k, (supplier as unknown as Record<string, unknown>)[k] ?? (empty as Record<string, unknown>)[k]]),
      ),
      payment_days: String(supplier.payment_days ?? 0),
      currency: supplier.currency ?? 'SAR',
      ...Object.fromEntries(
        PAYMENT_LIMITS.map((p) => [limitKey(p), supplier[limitKey(p)] == null ? '' : String(Number(supplier[limitKey(p)]))]),
      ),
    })
  }
  open.value = true
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  // A number box gives a number, a text box a string: either way, empty means none.
  const nul = (v: string | number | null | undefined) => {
    const text = String(v ?? '').trim()
    return text === '' ? null : text
  }
  const data = {
    name_en: form.name_en,
    name_ar: nul(form.name_ar),
    vat_number: nul(form.vat_number),
    cr_number: nul(form.cr_number),
    mobile: nul(form.mobile),
    email: nul(form.email),
    address: nul(form.address),
    default_account_id: form.default_account_id,
    payment_days: Number(form.payment_days) || 0,
    currency: form.currency,
    notes: nul(form.notes),
    is_active: form.is_active,
    ...(isOwner.value ? Object.fromEntries(PAYMENT_LIMITS.map((p) => [limitKey(p), nul(form[limitKey(p)])])) : {}),
  }
  try {
    if (editing.value) await accountingApi.updateSupplier(editing.value.id, data)
    else await accountingApi.createSupplier(data)
    toast.success(t('accounting.saved'))
    open.value = false
    await load(page.value?.current_page ?? 1)
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) errors.value = fields
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template v-if="canManage" #actions>
        <AppButton variant="primary" :icon="Plus" @click="edit(null)">{{ t('accounting.suppliers.new') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <label class="relative" style="min-width: 16rem">
        <Search class="pointer-events-none absolute start-3 top-3 size-4 text-subtle" />
        <input
          v-model.lazy="filters.q"
          type="search"
          class="h-10 w-full rounded-lg border border-line bg-surface ps-9 pe-3 text-sm"
          :placeholder="t('accounting.suppliers.search')"
        />
      </label>
      <AppCheckbox v-model="filters.all" :label="t('accounting.suppliers.show_inactive')" />
      <ListPager v-if="page && page.total" class="ms-auto" :meta="page" @change="(p, n) => ((perPage = n), load(p))" />
    </div>

    <AppCard :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="code" :label="t('accounting.suppliers.code')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="name" :label="t('accounting.suppliers.name')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="vat_number" :label="t('accounting.suppliers.vat_number')" />
              </th>
              <th class="px-4 py-3 text-start font-medium">
                <SortButton v-model:sort="filters.sort" by="mobile" :label="t('accounting.suppliers.mobile')" />
              </th>
              <th class="px-4 py-3 text-end font-medium">{{ t('accounting.suppliers.owed') }}</th>
              <th class="px-4 py-3" />
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="s in page?.data ?? []" :key="s.id" class="hover:bg-surface-muted/60" :class="!s.is_active ? 'opacity-60' : ''">
              <td class="px-4 py-2.5 font-mono text-xs">
                <span class="inline-flex items-center gap-1"
                  >{{ s.code }}<ChatterButton :id="s.id" type="supplier" :title="`${s.code} · ${s.name_en}`"
                /></span>
              </td>
              <td class="px-4 py-2.5">
                <button type="button" class="text-start font-medium hover:underline" @click="edit(s)">
                  {{ local(s.name_en, s.name_ar) }}
                </button>
              </td>
              <td class="px-4 py-2.5 font-mono text-xs" dir="ltr">{{ s.vat_number || '—' }}</td>
              <td class="px-4 py-2.5" dir="ltr">{{ s.mobile || '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums" :class="Number(s.balance) > 0 ? 'font-medium' : 'text-muted'">
                {{ amount(s.balance) }}
              </td>
              <td class="px-4 py-2.5 text-end">
                <AppButton size="sm" variant="ghost" :icon="ReceiptText" :to="{ name: 'accounting.bills', query: { supplier_id: s.id } }">
                  {{ t('accounting.tabs.bills') }}
                </AppButton>
              </td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="6" class="px-4 py-10 text-center text-ink-soft">{{ t('accounting.suppliers.empty') }}</td>
            </tr>
            <tr v-if="loading && !page?.data.length">
              <td colspan="6" class="py-10 text-center"><AppSpinner /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <AppDialog
      v-model:open="open"
      :title="editing ? `${editing.code} · ${local(editing.name_en, editing.name_ar)}` : t('accounting.suppliers.new')"
      size="lg"
    >
      <form id="supplier-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="save">
        <AppInput v-model="form.name_en" :label="t('accounting.suppliers.name_en')" :error="errors.name_en" required />
        <AppInput v-model="form.name_ar" :label="t('accounting.suppliers.name_ar')" :error="errors.name_ar" dir="rtl" />
        <AppInput v-model="form.vat_number" :label="t('accounting.suppliers.vat_number')" :error="errors.vat_number" dir="ltr" />
        <AppInput v-model="form.cr_number" :label="t('accounting.suppliers.cr_number')" :error="errors.cr_number" dir="ltr" />
        <AppInput v-model="form.mobile" :label="t('accounting.suppliers.mobile')" :error="errors.mobile" dir="ltr" />
        <AppInput v-model="form.email" type="email" :label="t('accounting.suppliers.email')" :error="errors.email" dir="ltr" />
        <AppInput v-model="form.address" :label="t('accounting.suppliers.address')" :error="errors.address" class="sm:col-span-2" />
        <label class="grid gap-1.5">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.suppliers.default_account') }}</span>
          <AccountSelect
            v-model="form.default_account_id"
            :accounts="accounts"
            :types="['expense', 'asset']"
            :placeholder="t('common.none')"
          />
          <span class="text-xs text-muted">{{ t('accounting.suppliers.default_account_hint') }}</span>
        </label>
        <AppInput v-model="form.payment_days" type="number" :label="t('accounting.suppliers.payment_days')" :error="errors.payment_days" />
        <AppSelect
          v-model="form.currency"
          :label="t('currency.supplier_currency')"
          :options="
            currencies
              .filter((c) => c.is_active || c.code === form.currency)
              .map((c) => ({ value: c.code, label: `${c.code} · ${local(c.name_en, c.name_ar)}` }))
          "
        />
        <fieldset class="rounded-lg border border-line p-3 sm:col-span-2" data-test="payment-limits">
          <legend class="px-1 text-sm font-medium text-ink-soft">{{ t('accounting.suppliers.limits_title') }}</legend>
          <p class="mb-3 text-xs text-muted">
            {{ isOwner ? t('accounting.suppliers.limits_hint') : t('accounting.suppliers.limits_owner_only') }}
          </p>
          <div class="grid gap-3 sm:grid-cols-4">
            <AppInput
              v-for="p in PAYMENT_LIMITS"
              :key="p"
              v-model="form[limitKey(p)]"
              type="number"
              min="0"
              step="0.01"
              dir="ltr"
              :disabled="!isOwner"
              :placeholder="t('accounting.suppliers.no_limit')"
              :label="t(`accounting.suppliers.limit_${p}`)"
              :error="errors[limitKey(p)]"
            />
          </div>
        </fieldset>
        <AppTextarea v-model="form.notes" :label="t('accounting.suppliers.notes')" class="sm:col-span-2" />
        <AppCheckbox v-model="form.is_active" :label="t('common.active')" />
      </form>
      <template #footer>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton v-if="canManage" variant="primary" type="submit" form="supplier-form" :loading="saving">{{
          t('common.save')
        }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
