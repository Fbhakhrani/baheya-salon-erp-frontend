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
import AppTextarea from '@/components/ui/AppTextarea.vue'
import ColorInput from '@/components/ui/ColorInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { offersApi, type PackageInput } from '@/modules/offers/api'
import OffersTabs from '@/modules/offers/components/OffersTabs.vue'
import { servicesApi } from '@/modules/services/api'
import type { PackageKind, Service } from '@/types/api'

/** A package on the menu: what it includes, its price, how long it lasts, a member discount. */
const props = defineProps<{ id?: string }>()
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const toast = useToast()
const format = useFormat()

const services = ref<Service[]>([])
const products = ref<{ id: string; code: string; name_en: string; name_ar: string | null }[]>([])
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const canEdit = computed(() => session.can('offers.manage'))

interface Form extends Omit<PackageInput, 'price' | 'validity_days' | 'discount_percent'> {
  price: string | number
  validity_days: number | null
  discount_percent: string | number | null
}
const form = reactive<Form>({
  kind: 'sessions',
  name_en: '',
  name_ar: '',
  description: '',
  price: '',
  validity_days: 365,
  discount_percent: null,
  discount_applies: 'services',
  color: null,
  is_active: true,
  items: [],
})

onMounted(async () => {
  ;[services.value, products.value] = await Promise.all([servicesApi.all(), offersApi.products()])
  if (props.id) {
    const p = await offersApi.package(props.id)
    Object.assign(form, {
      ...p,
      discount_applies: p.discount_applies ?? 'services',
      items: (p.items ?? []).map((i) => ({ service_id: i.service_id, product_id: i.product_id, quantity: i.quantity })),
    })
  } else {
    form.items = [{ service_id: null, product_id: null, quantity: 1 }]
  }
})

const local = (item: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && item.name_ar) || item.name_en
const kinds = (['sessions', 'bundle', 'membership'] as PackageKind[]).map((k) => ({ value: k, label: t(`offers.kinds.${k}`) }))
const itemOptions = computed(() => [
  ...services.value.map((s) => ({ value: `s:${s.id}`, label: `${local(s)} · ${format.money(s.price)}` })),
  ...(form.kind === 'bundle' ? products.value.map((p) => ({ value: `p:${p.id}`, label: `${local(p)} (${t('offers.product')})` })) : []),
])

/** What the items cost at their own prices, to show the saving. */
const normalPrice = computed(() =>
  form.items.reduce((sum, i) => sum + Number(services.value.find((s) => s.id === i.service_id)?.price ?? 0) * i.quantity, 0),
)

function pick(index: number, value: string): void {
  const item = form.items[index]!
  const serviceId = value.startsWith('s:') ? value.slice(2) : null
  const productId = value.startsWith('p:') ? value.slice(2) : null
  // Already in the package: one line per service or product, so its quantity goes up instead.
  const same = form.items.findIndex(
    (other, i) => i !== index && ((serviceId && other.service_id === serviceId) || (productId && other.product_id === productId)),
  )
  if (same !== -1) {
    form.items[same]!.quantity += item.quantity || 1
    form.items.splice(index, 1)
    toast.success(t('offers.merged_line'))
    return
  }
  item.service_id = serviceId
  item.product_id = productId
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const input: PackageInput = {
      ...form,
      price: String(form.price),
      validity_days: form.kind === 'bundle' ? null : form.validity_days || null,
      discount_percent: form.kind === 'membership' && form.discount_percent ? String(form.discount_percent) : null,
      discount_applies: form.kind === 'membership' && form.discount_percent ? form.discount_applies : null,
      items: form.items.filter((i) => i.service_id || i.product_id),
    }
    await offersApi.savePackage(props.id ?? null, input)
    toast.success(t('offers.saved'))
    await router.push({ name: 'offers.packages' })
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) {
      const all = Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? ''] as const)
      errors.value = Object.fromEntries(all)
      // A line's error shows under the list of lines.
      const line = all.find(([k]) => k.startsWith('items.'))
      if (line && !errors.value.items) errors.value.items = line[1]
      // Anything on a field not on screen still has to be seen.
      const shown = ['name_en', 'name_ar', 'items', 'price', 'validity_days', 'discount_percent']
      const hidden = all.find(([k]) => !shown.includes(k) && !k.startsWith('items.'))
      if (hidden) toast.error(hidden[1])
    } else toast.error(errorMessage(e, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.id) return
  await offersApi.removePackage(props.id)
  await router.push({ name: 'offers.packages' })
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="id ? form.name_en || t('offers.package') : t('offers.new_package')">
      <template #actions>
        <AppButton v-if="id && canEdit" variant="ghost" @click="remove">{{ t('common.delete') }}</AppButton>
        <AppButton :to="{ name: 'offers.packages' }">{{ t('common.cancel') }}</AppButton>
        <AppButton v-if="canEdit" type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>
    <OffersTabs />

    <div class="grid gap-6 xl:grid-cols-3">
      <div class="flex flex-col gap-6 xl:col-span-2">
        <AppCard :title="t('offers.package')">
          <div class="mb-4 grid gap-2 sm:grid-cols-3" role="radiogroup">
            <button
              v-for="k in kinds"
              :key="k.value"
              type="button"
              role="radio"
              :aria-checked="form.kind === k.value"
              class="rounded-lg border p-3 text-start"
              :class="form.kind === k.value ? 'border-primary bg-primary-soft' : 'border-line'"
              :disabled="!!id"
              @click="form.kind = k.value"
            >
              <span class="block text-sm font-medium">{{ k.label }}</span>
              <span class="block text-xs text-muted">{{ t(`offers.kind_hints.${k.value}`) }}</span>
            </button>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput v-model="form.name_en" :label="t('offers.name_en')" required :error="errors.name_en" />
            <AppInput v-model="form.name_ar" :label="t('offers.name_ar')" dir="rtl" :error="errors.name_ar" />
            <AppTextarea v-model="form.description" class="sm:col-span-2" :label="t('offers.description')" :rows="2" />
          </div>
        </AppCard>

        <AppCard :title="form.kind === 'membership' ? t('offers.included_sessions') : t('offers.includes')">
          <ul class="flex flex-col gap-2">
            <li v-for="(item, i) in form.items" :key="i" class="flex items-center gap-2">
              <AppSelect
                class="min-w-0 flex-1"
                :model-value="item.service_id ? `s:${item.service_id}` : item.product_id ? `p:${item.product_id}` : null"
                :options="itemOptions"
                :placeholder="t('offers.choose_item')"
                :aria-label="t('offers.item')"
                @update:model-value="(v) => pick(i, String(v ?? ''))"
              />
              <input
                v-model.number="item.quantity"
                type="number"
                min="1"
                max="100"
                dir="ltr"
                class="h-10 w-20 rounded-lg border border-line px-2 text-sm"
                :aria-label="t('pos.qty')"
              />
              <button
                type="button"
                class="grid size-10 place-items-center rounded-lg text-subtle hover:text-danger"
                :aria-label="t('common.delete')"
                @click="form.items.splice(i, 1)"
              >
                <Trash2 class="size-4" />
              </button>
            </li>
          </ul>
          <p v-if="errors.items" class="mt-2 text-xs text-danger">{{ errors.items }}</p>
          <button
            type="button"
            class="mt-3 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
            @click="form.items.push({ service_id: null, product_id: null, quantity: 1 })"
          >
            <Plus class="size-4" /> {{ t('offers.add_item') }}
          </button>
          <p v-if="normalPrice > 0 && form.kind !== 'membership'" class="mt-3 text-sm text-muted">
            {{ t('offers.normal_price', { amount: format.money(normalPrice) }) }}
            <span v-if="Number(form.price) > 0 && Number(form.price) < normalPrice" class="text-success">
              · {{ t('offers.saving', { amount: format.money(normalPrice - Number(form.price)) }) }}
            </span>
          </p>
        </AppCard>
      </div>

      <div class="flex flex-col gap-6">
        <AppCard :title="t('offers.price_and_terms')">
          <div class="flex flex-col gap-4">
            <AppInput v-model="form.price" type="number" dir="ltr" :label="t('offers.price_incl_vat')" required :error="errors.price" />
            <AppInput
              v-if="form.kind !== 'bundle'"
              v-model.number="form.validity_days"
              type="number"
              dir="ltr"
              :label="t('offers.validity_days')"
              :hint="t('offers.validity_hint')"
              :error="errors.validity_days"
            />
            <template v-if="form.kind === 'membership'">
              <AppInput
                v-model="form.discount_percent"
                type="number"
                dir="ltr"
                :label="t('offers.member_percent')"
                :error="errors.discount_percent"
              />
              <AppSelect
                v-model="form.discount_applies"
                :label="t('offers.member_on')"
                :options="(['services', 'products', 'all'] as const).map((v) => ({ value: v, label: t(`offers.applies_option.${v}`) }))"
              />
            </template>
            <ColorInput v-model="form.color" :label="t('offers.colour')" />
            <AppCheckbox v-model="form.is_active" :label="t('offers.on_sale')" />
          </div>
        </AppCard>
      </div>
    </div>
  </form>
</template>
