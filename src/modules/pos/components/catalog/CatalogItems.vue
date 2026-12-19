<script setup lang="ts">
import { Package, Search, Tag } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { useLocalName } from '@/composables/useLocalName'
import CategoryFilter, { type FilterCategory } from '@/modules/pos/components/CategoryFilter.vue'
import type { PosCatalog } from '@/types/api'

type CatalogService = PosCatalog['services'][number]
type CatalogProduct = PosCatalog['products'][number]

const bookingMode = defineModel<'appointment' | 'walk_in'>('bookingMode', { required: true })

const bookingOrder = defineModel<'staff_first' | 'time_first'>('bookingOrder', { required: true })

const chooseBeautician = defineModel<boolean>('chooseBeautician', { required: true })

/**
 * The till's services or products to tap into the cart, searched by name, code, barcode or
 * category. Scanning a barcode into the search box adds the product at once. Services come with
 * how they are booked: an appointment (staff or time first) or the walk-in queue.
 */
const props = defineProps<{
  tab: 'services' | 'products'
  services: CatalogService[]
  products: CatalogProduct[]
  deals: PosCatalog['deals']
}>()

const emit = defineEmits<{ 'add-service': [service: CatalogService]; 'add-product': [product: CatalogProduct] }>()

const { t } = useI18n()
const format = useFormat()
const local = useLocalName()

const term = ref('')
const category = ref<string | null>(null)

watch(
  () => props.tab,
  () => {
    category.value = null
    term.value = ''
  },
)

const categories = computed(() => {
  const list = props.tab === 'products' ? props.products : props.services
  const seen = new Map<string, FilterCategory>()
  for (const item of list) {
    if (!item.category) continue
    const c = seen.get(item.category.id)
    if (c) c.count++
    else seen.set(item.category.id, { ...item.category, count: 1 })
  }
  return [...seen.values()]
})

const matches = (item: {
  name_en: string
  name_ar: string | null
  code: string
  category: { id: string; name_en: string; name_ar: string | null } | null
  barcode?: string | null
}) => {
  const q = term.value.trim().toLowerCase()
  const inCategory = !category.value || item.category?.id === category.value
  const found =
    !q ||
    `${item.name_en} ${item.name_ar ?? ''} ${item.code} ${item.barcode ?? ''} ${item.category?.name_en ?? ''} ${item.category?.name_ar ?? ''}`
      .toLowerCase()
      .includes(q)
  return inCategory && found
}
const services = computed(() => props.services.filter(matches))
const products = computed(() => props.products.filter(matches))

function onSearchEnter(): void {
  const code = term.value.trim()
  const product = props.products.find((p) => p.barcode === code || p.code.toLowerCase() === code.toLowerCase())
  if (product) {
    emit('add-product', product)
    term.value = ''
  }
}
</script>

<template>
  <div class="flex flex-1 flex-col p-4">
    <div v-if="tab === 'services'" class="mb-3 flex flex-wrap items-center gap-3">
      <div class="inline-flex rounded-lg border border-line p-0.5" role="radiogroup" :aria-label="t('pos.booking.mode')">
        <button
          v-for="m in ['appointment', 'walk_in'] as const"
          :key="m"
          type="button"
          role="radio"
          :aria-checked="bookingMode === m"
          class="rounded-md px-3 py-1.5 text-sm"
          :class="bookingMode === m ? 'bg-primary font-medium text-white' : 'text-ink-soft hover:text-ink'"
          @click="bookingMode = m"
        >
          {{ t(`pos.booking.${m}`) }}
        </button>
      </div>
      <div
        v-if="bookingMode === 'appointment'"
        class="inline-flex rounded-lg bg-surface-muted p-0.5 text-xs"
        role="radiogroup"
        :aria-label="t('pos.booking.order')"
      >
        <button
          v-for="o in ['staff_first', 'time_first'] as const"
          :key="o"
          type="button"
          role="radio"
          :aria-checked="bookingOrder === o"
          class="rounded-md px-2.5 py-1"
          :class="bookingOrder === o ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink'"
          @click="bookingOrder = o"
        >
          {{ t(`pos.booking.${o}`) }}
        </button>
      </div>
      <label v-else class="flex items-center gap-2 text-sm text-ink-soft">
        <input v-model="chooseBeautician" type="checkbox" class="size-4 rounded border-line accent-primary" />
        {{ t('pos.booking.specific_staff') }}
      </label>
    </div>
    <div class="relative mb-3">
      <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
      <input
        v-model="term"
        type="search"
        class="h-10 w-full rounded-lg border border-line ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
        :placeholder="tab === 'products' ? t('pos.search_products') : t('pos.search_services')"
        :aria-label="t('common.search')"
        @keydown.enter.prevent="onSearchEnter"
      />
    </div>
    <div v-if="tab === 'services' && deals.length" class="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
      <Tag class="size-3.5 text-success" />
      <span v-for="d in deals" :key="d.id" class="rounded-full bg-success-soft px-2.5 py-0.5 text-success">{{ local(d) }}</span>
    </div>
    <CategoryFilter v-if="categories.length > 1" v-model="category" :categories="categories" :storage-key="tab" class="mb-3" />

    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
      <template v-if="tab === 'services'">
        <button
          v-for="s in services"
          :key="s.id"
          type="button"
          class="flex min-h-20 flex-col justify-between rounded-lg border border-line border-s-4 p-3 text-start hover:border-line-strong hover:shadow-sm"
          :style="{ borderInlineStartColor: s.color ?? 'var(--color-line-strong)' }"
          @click="emit('add-service', s)"
        >
          <span class="text-sm leading-snug font-medium text-ink">{{ local(s) }}</span>
          <span class="mt-1 flex justify-between text-xs text-muted"
            ><span>{{ t('bookings.duration_m', { m: s.duration_minutes }) }}</span
            ><span class="font-semibold text-ink">{{ format.money(s.price) }}</span></span
          >
        </button>
      </template>
      <template v-else>
        <button
          v-for="p in products"
          :key="p.id"
          type="button"
          class="flex min-h-20 flex-col justify-between rounded-lg border border-line p-3 text-start hover:border-line-strong hover:shadow-sm disabled:opacity-50"
          :disabled="Number(p.on_hand) <= 0"
          @click="emit('add-product', p)"
        >
          <span class="flex items-start gap-1.5 text-sm leading-snug font-medium text-ink"
            ><Package class="mt-0.5 size-3.5 shrink-0 text-subtle" />{{ local(p) }}</span
          >
          <span class="mt-1 flex justify-between text-xs text-muted"
            ><span>{{ t('pos.in_stock', { n: Number(p.on_hand) }) }}</span
            ><span class="font-semibold text-ink">{{ format.money(p.price) }}</span></span
          >
        </button>
      </template>
    </div>
    <p v-if="(tab === 'services' ? services : products).length === 0" class="py-8 text-center text-sm text-muted">
      {{ t('common.no_results') }}
    </p>
  </div>
</template>
