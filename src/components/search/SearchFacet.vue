<script setup lang="ts">
import { Filter, Layers, Star, X } from 'lucide-vue-next'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Facet } from './types'

const props = defineProps<{ facet: Facet }>()
defineEmits<{ remove: [] }>()

const { t } = useI18n()

const icon = computed(() => ({ favorite: Star, groupBy: Layers, filter: Filter, custom: Filter, field: null })[props.facet.kind])
const tone = computed(
  () =>
    ({
      favorite: 'bg-warning-soft text-warning',
      groupBy: 'bg-info-soft text-info',
      filter: 'bg-primary text-white',
      custom: 'bg-primary text-white',
      field: 'bg-primary text-white',
    })[props.facet.kind],
)
</script>

<template>
  <span class="group inline-flex h-7 max-w-full items-stretch overflow-hidden rounded-md border border-line bg-surface-muted text-xs">
    <span class="flex shrink-0 items-center px-2 font-semibold" :class="tone">
      <component :is="icon" v-if="icon" class="size-3.5" :class="{ 'fill-current': facet.kind === 'favorite' }" />
      <template v-else>{{ facet.title }}</template>
    </span>
    <span class="flex min-w-0 items-center gap-1 truncate px-2 text-ink">
      <template v-for="(value, index) in facet.values" :key="index">
        <span v-if="index > 0" class="text-subtle">{{ facet.separator === '>' ? '›' : t('search.or') }}</span>
        <span class="truncate">{{ value }}</span>
      </template>
    </span>
    <button
      type="button"
      class="grid w-6 shrink-0 place-items-center text-subtle hover:bg-line hover:text-ink"
      :aria-label="t('search.remove_facet')"
      @click.stop="$emit('remove')"
    >
      <X class="size-3.5" />
    </button>
  </span>
</template>
