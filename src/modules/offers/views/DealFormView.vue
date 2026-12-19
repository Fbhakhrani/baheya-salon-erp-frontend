<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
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
import { offersApi, type DealInput } from '@/modules/offers/api'
import OffersTabs from '@/modules/offers/components/OffersTabs.vue'
import { servicesApi } from '@/modules/services/api'
import type { Branch, Deal, Service, ServiceCategory } from '@/types/api'

/** A deal: a discount, a combo price or buy X get Y, with its dates, days and branches. */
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
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']

interface Form extends Omit<DealInput, 'weekdays' | 'branch_ids' | 'service_ids' | 'category_ids' | 'product_ids' | 'items'> {
  weekdays: string[]
  branch_ids: string[]
  service_ids: string[]
  category_ids: string[]
  product_ids: string[]
  items: { service_id: string; quantity: number }[]
}
const form = reactive<Form>({
  kind: 'discount',
  name_en: '',
  name_ar: '',
  starts_on: new Date().toISOString().slice(0, 10),
  ends_on: null,
  weekdays: [],
  branch_ids: [],
  applies_to: 'services',
  service_ids: [],
  category_ids: [],
  product_ids: [],
  discount_type: 'percent',
  value: '',
  items: [],
  price: '',
  buy_quantity: 2,
  get_quantity: 1,
  get_percent: '100',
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
    const d: Deal = await offersApi.deal(props.id)
    Object.assign(form, {
      ...d,
      weekdays: d.weekdays ?? [],
      branch_ids: d.branch_ids ?? [],
      service_ids: d.service_ids ?? [],
      category_ids: d.category_ids ?? [],
      product_ids: d.product_ids ?? [],
      items: d.items ?? [],
      discount_type: d.discount_type ?? 'percent',
      buy_quantity: d.buy_quantity ?? 2,
      get_quantity: d.get_quantity ?? 1,
      get_percent: d.get_percent ?? '100',
    })
  } else {
    form.items = [
      { service_id: '', quantity: 1 },
      { service_id: '', quantity: 1 },
    ]
  }
})

const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const toggle = (list: string[], value: string, on: boolean) => (on ? [...new Set([...list, value])] : list.filter((v) => v !== value))
const comboNormal = computed(() =>
  form.items.reduce((s, i) => s + Number(services.value.find((x) => x.id === i.service_id)?.price ?? 0) * i.quantity, 0),
)
const targetsServices = computed(() => form.kind !== 'combo' && form.applies_to !== 'products')
const targetsProducts = computed(() => form.kind !== 'combo' && form.applies_to !== 'services')

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const nullIfEmpty = (list: string[]) => (list.length ? list : null)
  const base = {
    kind: form.kind,
    name_en: form.name_en,
    name_ar: form.name_ar || null,
    starts_on: form.starts_on,
    ends_on: form.ends_on || null,
    weekdays: nullIfEmpty(form.weekdays),
    branch_ids: nullIfEmpty(form.branch_ids),
    is_active: form.is_active,
  }
  const targets = {
    applies_to: form.applies_to,
    service_ids: targetsServices.value ? nullIfEmpty(form.service_ids) : null,
    category_ids: targetsServices.value ? nullIfEmpty(form.category_ids) : null,
    product_ids: targetsProducts.value ? nullIfEmpty(form.product_ids) : null,
  }
  const input = {
    ...base,
    ...(form.kind === 'discount' ? { ...targets, discount_type: form.discount_type, value: form.value } : {}),
    ...(form.kind === 'combo' ? { items: form.items.filter((i) => i.service_id), price: form.price } : {}),
    ...(form.kind === 'buy_get'
      ? { ...targets, buy_quantity: form.buy_quantity, get_quantity: form.get_quantity, get_percent: form.get_percent }
      : {}),
  } as DealInput
  try {
    await offersApi.saveDeal(props.id ?? null, input)
    toast.success(t('offers.saved'))
    await router.push({ name: 'offers.deals' })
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
  await offersApi.removeDeal(props.id)
  await router.push({ name: 'offers.deals' })
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="id ? form.name_en || t('offers.deal') : t('offers.new_deal')">
      <template #actions>
        <AppButton v-if="id && canEdit" variant="ghost" @click="remove">{{ t('common.delete') }}</AppButton>
        <AppButton :to="{ name: 'offers.deals' }">{{ t('common.cancel') }}</AppButton>
        <AppButton v-if="canEdit" type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>
    <OffersTabs />

    <div class="grid gap-6 xl:grid-cols-3">
      <div class="flex flex-col gap-6 xl:col-span-2">
        <AppCard :title="t('offers.deal')">
          <div class="mb-4 grid gap-2 sm:grid-cols-3" role="radiogroup">
            <button
              v-for="k in ['discount', 'combo', 'buy_get'] as const"
              :key="k"
              type="button"
              role="radio"
              :aria-checked="form.kind === k"
              class="rounded-lg border p-3 text-start"
              :class="form.kind === k ? 'border-primary bg-primary-soft' : 'border-line'"
              @click="form.kind = k"
            >
              <span class="block text-sm font-medium">{{ t(`offers.deal_kinds.${k}`) }}</span>
              <span class="block text-xs text-muted">{{ t(`offers.deal_hints.${k}`) }}</span>
            </button>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput v-model="form.name_en" :label="t('offers.name_en')" required :error="errors.name_en" />
            <AppInput v-model="form.name_ar" :label="t('offers.name_ar')" dir="rtl" />
          </div>

          <div v-if="form.kind === 'discount'" class="mt-4 grid gap-4 sm:grid-cols-2">
            <AppSelect
              v-model="form.discount_type"
              :label="t('offers.discount_type')"
              :options="[
                { value: 'percent', label: t('offers.percent_off') },
                { value: 'fixed', label: t('offers.amount_off') },
              ]"
            />
            <AppInput
              v-model="form.value"
              type="number"
              dir="ltr"
              :label="form.discount_type === 'percent' ? '%' : t('offers.amount_sar')"
              :error="errors.value"
            />
          </div>

          <div v-if="form.kind === 'combo'" class="mt-4">
            <ul class="flex flex-col gap-2">
              <li v-for="(item, i) in form.items" :key="i" class="flex items-center gap-2">
                <AppSelect
                  v-model="item.service_id"
                  class="min-w-0 flex-1"
                  :options="services.map((s) => ({ value: s.id, label: `${local(s)} · ${format.money(s.price)}` }))"
                  :placeholder="t('bookings.choose_service')"
                  :aria-label="t('bookings.service')"
                />
                <input
                  v-model.number="item.quantity"
                  type="number"
                  min="1"
                  dir="ltr"
                  class="h-10 w-20 rounded-lg border border-line px-2 text-sm"
                  :aria-label="t('pos.qty')"
                />
                <button
                  type="button"
                  class="grid size-10 place-items-center text-subtle hover:text-danger"
                  :aria-label="t('common.delete')"
                  @click="form.items.splice(i, 1)"
                >
                  <Trash2 class="size-4" />
                </button>
              </li>
            </ul>
            <button
              type="button"
              class="mt-2 inline-flex items-center gap-1.5 text-sm text-primary"
              @click="form.items.push({ service_id: '', quantity: 1 })"
            >
              <Plus class="size-4" /> {{ t('offers.add_item') }}
            </button>
            <p v-if="errors.items" class="mt-1 text-xs text-danger">{{ errors.items }}</p>
            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              <AppInput v-model="form.price" type="number" dir="ltr" :label="t('offers.combo_price')" :error="errors.price" />
              <p class="self-end pb-2 text-sm text-muted">{{ t('offers.normal_price', { amount: format.money(comboNormal) }) }}</p>
            </div>
          </div>

          <div v-if="form.kind === 'buy_get'" class="mt-4 grid gap-4 sm:grid-cols-3">
            <AppInput v-model.number="form.buy_quantity" type="number" dir="ltr" :label="t('offers.buy')" />
            <AppInput v-model.number="form.get_quantity" type="number" dir="ltr" :label="t('offers.get')" />
            <AppInput
              v-model="form.get_percent"
              type="number"
              dir="ltr"
              :label="t('offers.get_percent')"
              :hint="t('offers.get_percent_hint')"
            />
          </div>
        </AppCard>

        <AppCard v-if="form.kind !== 'combo'" :title="t('offers.applies_to')">
          <AppSelect
            v-model="form.applies_to"
            class="mb-4 max-w-xs"
            :options="(['services', 'products', 'all'] as const).map((v) => ({ value: v, label: t(`offers.applies_option.${v}`) }))"
          />
          <p class="mb-3 text-xs text-muted">{{ t('offers.targets_hint') }}</p>
          <div v-if="targetsServices" class="grid gap-4 md:grid-cols-2">
            <fieldset>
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
            <fieldset class="max-h-64 overflow-y-auto">
              <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('offers.services') }}</legend>
              <AppCheckbox
                v-for="s in services"
                :key="s.id"
                class="mb-1.5"
                :label="local(s)"
                :model-value="form.service_ids.includes(s.id)"
                @update:model-value="(on) => (form.service_ids = toggle(form.service_ids, s.id, on))"
              />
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
          <fieldset>
            <legend class="mb-2 text-sm font-medium text-ink-soft">{{ t('offers.weekdays') }}</legend>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="d in DAYS"
                :key="d"
                type="button"
                class="rounded-full border px-3 py-1 text-xs"
                :class="form.weekdays.includes(d) ? 'border-primary bg-primary text-white' : 'border-line'"
                :aria-pressed="form.weekdays.includes(d)"
                @click="form.weekdays = toggle(form.weekdays, d, !form.weekdays.includes(d))"
              >
                {{ t(`hours.days.${d}`) }}
              </button>
            </div>
            <p class="mt-1 text-xs text-muted">{{ t('offers.every_day_hint') }}</p>
          </fieldset>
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
    </div>
  </form>
</template>
