<script setup lang="ts">
import { RefreshCw } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { offersApi, type VoucherInput } from '@/modules/offers/api'
import OffersTabs from '@/modules/offers/components/OffersTabs.vue'
import { voucherSummary } from '@/modules/offers/summary'
import { servicesApi } from '@/modules/services/api'
import type { Branch, Service, ServiceCategory, Voucher } from '@/types/api'

/** A discount voucher: its code, what it takes off, what it applies to, and its limits. */
const props = defineProps<{ id?: string }>()
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const toast = useToast()
const format = useFormat()

const services = ref<Service[]>([])
const categories = ref<ServiceCategory[]>([])
const products = ref<{ id: string; code: string; name_en: string; name_ar: string | null }[]>([])
const branches = ref<Branch[]>([])
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const canEdit = computed(() => session.can('offers.manage'))
const serviceFilter = ref('')
const uses = ref<{ uses: number; given: string } | null>(null)

interface Form extends Omit<VoucherInput, 'branch_ids' | 'service_ids' | 'category_ids' | 'product_ids'> {
  branch_ids: string[]
  service_ids: string[]
  category_ids: string[]
  product_ids: string[]
}
const form = reactive<Form>({
  code: '',
  name_en: '',
  name_ar: '',
  discount_type: 'percent',
  value: '',
  max_discount: null,
  min_spend: null,
  applies_to: 'all',
  service_ids: [],
  category_ids: [],
  product_ids: [],
  with_offers: true,
  branch_ids: [],
  starts_on: new Date().toISOString().slice(0, 10),
  ends_on: null,
  usage_limit: null,
  per_client_limit: null,
  is_active: true,
})

onMounted(async () => {
  ;[services.value, categories.value, products.value, branches.value] = await Promise.all([
    servicesApi.all(),
    servicesApi.categories(),
    offersApi.products(),
    servicesApi.branches(),
  ])
  if (props.id) {
    const v: Voucher = await offersApi.voucher(props.id)
    uses.value = { uses: v.uses, given: v.discount_given ?? '0' }
    Object.assign(form, {
      ...v,
      branch_ids: v.branch_ids ?? [],
      service_ids: v.service_ids ?? [],
      category_ids: v.category_ids ?? [],
      product_ids: v.product_ids ?? [],
    })
  } else {
    newCode()
  }
})

const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const toggle = (list: string[], value: string, on: boolean) => (on ? [...new Set([...list, value])] : list.filter((v) => v !== value))
const targetsServices = computed(() => form.applies_to !== 'products')
const targetsProducts = computed(() => form.applies_to !== 'services')
const shownServices = computed(() => {
  const q = serviceFilter.value.trim().toLowerCase()
  const list = q
    ? services.value.filter((s) => `${s.name_en} ${s.name_ar ?? ''} ${s.code ?? ''}`.toLowerCase().includes(q))
    : services.value
  return list.slice(0, 200)
})
const preview = computed(() =>
  form.value ? voucherSummary({ ...form, value: String(form.value) } as unknown as Voucher, t, format.money) : '',
)

/** A code that is easy to read out: no 0/O or 1/I. */
function newCode(): void {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  form.code = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const nullIfEmpty = (list: string[]) => (list.length ? list : null)
  const blank = (v: unknown) => (v === '' || v === undefined ? null : v)
  const input = {
    code: form.code.trim().toUpperCase(),
    name_en: form.name_en,
    name_ar: form.name_ar || null,
    discount_type: form.discount_type,
    value: form.value,
    max_discount: form.discount_type === 'percent' ? blank(form.max_discount) : null,
    min_spend: blank(form.min_spend),
    applies_to: form.applies_to,
    service_ids: targetsServices.value ? nullIfEmpty(form.service_ids) : null,
    category_ids: targetsServices.value ? nullIfEmpty(form.category_ids) : null,
    product_ids: targetsProducts.value ? nullIfEmpty(form.product_ids) : null,
    with_offers: form.with_offers,
    branch_ids: nullIfEmpty(form.branch_ids),
    starts_on: form.starts_on,
    ends_on: form.ends_on || null,
    usage_limit: blank(form.usage_limit),
    per_client_limit: blank(form.per_client_limit),
    is_active: form.is_active,
  } as VoucherInput
  try {
    await offersApi.saveVoucher(props.id ?? null, input)
    toast.success(t('offers.saved'))
    await router.push({ name: 'offers.vouchers' })
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
    else toast.error(errorMessage(e, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.id) return
  await offersApi.removeVoucher(props.id)
  await router.push({ name: 'offers.vouchers' })
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="id ? form.name_en || t('offers.voucher') : t('offers.new_voucher')">
      <template #actions>
        <AppButton v-if="id && canEdit" variant="ghost" @click="remove">{{ t('common.delete') }}</AppButton>
        <AppButton :to="{ name: 'offers.vouchers' }">{{ t('common.cancel') }}</AppButton>
        <AppButton v-if="canEdit" type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>
    <OffersTabs />

    <div class="grid gap-6 xl:grid-cols-3">
      <div class="flex flex-col gap-6 xl:col-span-2">
        <AppCard :title="t('offers.voucher')">
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="flex items-start gap-2">
              <div class="min-w-0 flex-1">
                <AppInput
                  v-model="form.code"
                  dir="ltr"
                  class="font-mono tracking-wider uppercase"
                  :label="t('offers.voucher_code')"
                  :hint="t('offers.voucher_code_hint')"
                  :error="errors.code"
                />
              </div>
              <AppButton
                v-if="!id"
                class="mt-6"
                :icon="RefreshCw"
                :aria-label="t('offers.new_code')"
                :title="t('offers.new_code')"
                @click="newCode"
              />
            </div>
            <div />
            <AppInput v-model="form.name_en" :label="t('offers.name_en')" required :error="errors.name_en" />
            <AppInput v-model="form.name_ar" :label="t('offers.name_ar')" dir="rtl" />
          </div>

          <div class="mt-4 grid gap-4 sm:grid-cols-3">
            <AppSelect
              v-model="form.discount_type"
              :label="t('offers.discount_type')"
              :options="[
                { value: 'percent', label: t('offers.percent_off') },
                { value: 'fixed', label: t('offers.voucher_amount_off') },
              ]"
            />
            <AppInput
              v-model="form.value"
              type="number"
              dir="ltr"
              :label="form.discount_type === 'percent' ? t('offers.percent') : t('offers.amount_sar')"
              :error="errors.value"
            />
            <AppInput
              v-if="form.discount_type === 'percent'"
              v-model="form.max_discount"
              type="number"
              dir="ltr"
              :label="t('offers.max_discount')"
              :hint="t('offers.optional')"
              :error="errors.max_discount"
            />
          </div>
          <div class="mt-4 grid gap-4 sm:grid-cols-3">
            <AppInput
              v-model="form.min_spend"
              type="number"
              dir="ltr"
              :label="t('offers.min_spend')"
              :hint="t('offers.min_spend_hint')"
              :error="errors.min_spend"
            />
            <AppInput
              v-model.number="form.usage_limit"
              type="number"
              dir="ltr"
              :label="t('offers.usage_limit')"
              :hint="t('offers.no_limit_hint')"
              :error="errors.usage_limit"
            />
            <AppInput
              v-model.number="form.per_client_limit"
              type="number"
              dir="ltr"
              :label="t('offers.per_client_limit')"
              :hint="t('offers.per_client_hint')"
              :error="errors.per_client_limit"
            />
          </div>
          <p v-if="preview" class="mt-4 rounded-lg bg-primary-soft px-3 py-2 text-sm">{{ preview }}</p>
        </AppCard>

        <AppCard :title="t('offers.applies_to')">
          <AppSelect
            v-model="form.applies_to"
            class="mb-4 max-w-xs"
            :options="(['all', 'services', 'products'] as const).map((v) => ({ value: v, label: t(`offers.applies_option.${v}`) }))"
          />
          <AppCheckbox
            v-model="form.with_offers"
            class="mb-4"
            :label="t('offers.with_offers')"
            :description="t('offers.with_offers_hint')"
          />
          <p class="mb-3 text-xs text-muted">{{ t('offers.targets_hint') }}</p>
          <div v-if="targetsServices" class="grid gap-4 md:grid-cols-2">
            <fieldset class="max-h-72 overflow-y-auto">
              <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('offers.categories') }}</legend>
              <AppCheckbox
                v-for="c in categories"
                :key="c.id"
                class="mb-1.5"
                :label="local(c)"
                :model-value="form.category_ids.includes(c.id)"
                @update:model-value="(on) => (form.category_ids = toggle(form.category_ids, c.id, on))"
              />
            </fieldset>
            <fieldset>
              <legend class="mb-2 text-sm font-medium text-ink-soft">
                {{ t('offers.services') }}
                <span v-if="form.service_ids.length" class="text-xs font-normal text-muted">· {{ form.service_ids.length }}</span>
              </legend>
              <input
                v-model="serviceFilter"
                type="search"
                class="mb-2 h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm"
                :placeholder="t('offers.search_services')"
                :aria-label="t('offers.search_services')"
              />
              <div class="max-h-60 overflow-y-auto">
                <AppCheckbox
                  v-for="s in shownServices"
                  :key="s.id"
                  class="mb-1.5"
                  :label="local(s)"
                  :model-value="form.service_ids.includes(s.id)"
                  @update:model-value="(on) => (form.service_ids = toggle(form.service_ids, s.id, on))"
                />
              </div>
            </fieldset>
          </div>
          <fieldset v-if="targetsProducts" class="mt-4 max-h-48 overflow-y-auto">
            <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('offers.products') }}</legend>
            <AppCheckbox
              v-for="p in products"
              :key="p.id"
              class="mb-1.5"
              :label="local(p)"
              :model-value="form.product_ids.includes(p.id)"
              @update:model-value="(on) => (form.product_ids = toggle(form.product_ids, p.id, on))"
            />
          </fieldset>
        </AppCard>
      </div>

      <div class="flex flex-col gap-6">
        <AppCard :title="t('offers.when')">
          <div class="flex flex-col gap-4">
            <AppInput v-model="form.starts_on" type="date" :label="t('offers.starts_on')" :error="errors.starts_on" />
            <AppInput
              v-model="form.ends_on"
              type="date"
              :label="t('offers.ends_on')"
              :hint="t('offers.no_end_hint')"
              :error="errors.ends_on"
            />
            <fieldset v-if="branches.length > 1">
              <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('offers.branches') }}</legend>
              <AppCheckbox
                v-for="b in branches"
                :key="b.id"
                class="mb-1.5"
                :label="local({ name_en: b.name_en, name_ar: b.name_ar })"
                :model-value="form.branch_ids.includes(b.id)"
                @update:model-value="(on) => (form.branch_ids = toggle(form.branch_ids, b.id, on))"
              />
              <p class="text-xs text-muted">{{ t('offers.all_branches_hint') }}</p>
            </fieldset>
            <AppCheckbox v-model="form.is_active" :label="t('offers.active')" />
          </div>
        </AppCard>
        <AppCard v-if="uses" :title="t('offers.uses')">
          <dl class="grid grid-cols-2 gap-2 text-sm">
            <dt class="text-muted">{{ t('offers.times_used') }}</dt>
            <dd class="text-end" dir="ltr">{{ uses.uses }}{{ form.usage_limit ? ` / ${form.usage_limit}` : '' }}</dd>
            <dt class="text-muted">{{ t('offers.discount_given') }}</dt>
            <dd class="text-end">{{ format.money(uses.given) }}</dd>
          </dl>
        </AppCard>
      </div>
    </div>
  </form>
</template>
