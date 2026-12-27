<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { Search } from 'lucide-vue-next'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { inventoryApi } from '@/modules/inventory/api'
import type { Product } from '@/types/api'

/** Type part of a product's name or code and pick it. Emits the product; the box clears. */
/** branchId: show each product's stock at that branch only. */
const props = withDefaults(defineProps<{ filters?: string[]; exclude?: string[]; placeholder?: string; branchId?: string | null }>(), {
  filters: () => ['active'],
  exclude: () => [],
  placeholder: undefined,
})
const emit = defineEmits<{ pick: [product: Product] }>()

const { t, locale } = useI18n()
const term = ref('')
const results = ref<Product[]>([])
const open = ref(false)
const highlighted = ref(0)

async function search(): Promise<void> {
  const found = await inventoryApi.findProducts(term.value, props.filters, props.branchId)
  results.value = found.filter((p) => !props.exclude.includes(p.id))
  highlighted.value = 0
  open.value = true
}

watchDebounced(term, search, { debounce: 200 })

function pick(product: Product | undefined): void {
  if (!product) return
  emit('pick', product)
  term.value = ''
  open.value = false
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') highlighted.value = Math.min(highlighted.value + 1, results.value.length - 1)
  else if (event.key === 'ArrowUp') highlighted.value = Math.max(highlighted.value - 1, 0)
  else if (event.key === 'Enter') {
    event.preventDefault()
    pick(results.value[highlighted.value])
  } else if (event.key === 'Escape') open.value = false
  else return
  event.preventDefault()
}

const name = (p: Product) => (locale.value === 'ar' && p.name_ar) || p.name_en
</script>

<template>
  <div class="relative">
    <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
    <input
      v-model="term"
      type="search"
      role="combobox"
      :aria-expanded="open"
      :placeholder="placeholder ?? t('inventory.add_product')"
      class="h-10 w-full rounded-lg border border-line bg-surface ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
      @focus="search"
      @blur="open = false"
      @keydown="onKeydown"
    />
    <ul
      v-if="open && results.length"
      role="listbox"
      class="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
    >
      <li
        v-for="(product, index) in results"
        :key="product.id"
        role="option"
        :aria-selected="index === highlighted"
        class="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm"
        :class="{ 'bg-surface-muted': index === highlighted }"
        @mouseenter="highlighted = index"
        @mousedown.prevent="pick(product)"
      >
        <span>
          <span class="font-medium text-ink" dir="auto">{{ name(product) }}</span>
          <span class="ms-2 font-mono text-xs text-muted">{{ product.code }}</span>
        </span>
        <span class="text-xs text-muted" dir="ltr"
          >{{ product.usable ?? product.on_hand ?? '0' }} {{ t(`inventory.units.${product.unit}`) }}</span
        >
      </li>
    </ul>
    <p
      v-else-if="open && term"
      class="absolute z-20 mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-muted shadow-lg"
    >
      {{ t('common.no_results') }}
    </p>
  </div>
</template>
