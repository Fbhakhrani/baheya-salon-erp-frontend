<script setup lang="ts">
import { Crown } from 'lucide-vue-next'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import { useLocalName } from '@/composables/useLocalName'
import type { Package } from '@/types/api'

/** Packages on sale, by kind: bundles for anyone; sessions and memberships for the chosen client. */
const props = defineProps<{ packages: Package[]; hasClient: boolean }>()

const emit = defineEmits<{ add: [pkg: Package] }>()

const { t } = useI18n()
const format = useFormat()
const local = useLocalName()

const groups = computed(() =>
  (['bundle', 'sessions', 'membership'] as const)
    .map((kind) => ({ kind, packages: props.packages.filter((p) => p.kind === kind) }))
    .filter((g) => g.packages.length),
)
</script>

<template>
  <div class="flex flex-col gap-5 p-4">
    <p v-if="!groups.length" class="text-sm text-muted">{{ t('offers.no_packages') }}</p>
    <section v-for="group in groups" :key="group.kind">
      <h3 class="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{{ t(`offers.kinds_plural.${group.kind}`) }}</h3>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
        <button
          v-for="p in group.packages"
          :key="p.id"
          type="button"
          class="flex flex-col gap-1 rounded-lg border border-line border-s-4 p-3 text-start hover:border-line-strong hover:shadow-sm disabled:opacity-50"
          :style="{ borderInlineStartColor: p.color ?? 'var(--color-line-strong)' }"
          :disabled="p.kind !== 'bundle' && !hasClient"
          :title="p.kind !== 'bundle' && !hasClient ? t('offers.choose_client_first') : ''"
          @click="emit('add', p)"
        >
          <span class="flex items-center gap-1.5 text-sm font-medium text-ink">
            <Crown v-if="p.kind === 'membership'" class="size-3.5 text-warning" />{{ local(p) }}
          </span>
          <span class="text-xs text-muted">{{
            (p.items ?? []).map((i) => `${local({ name_en: i.name_en ?? '', name_ar: i.name_ar })} ×${i.quantity}`).join(' · ')
          }}</span>
          <span class="mt-1 flex justify-between text-xs">
            <span class="text-muted">
              <template v-if="p.discount_percent">−{{ Number(p.discount_percent) }}% · </template>
              <template v-if="p.validity_days">{{ t('offers.valid_days', { n: p.validity_days }) }}</template>
            </span>
            <span class="font-semibold text-ink">{{ format.money(p.price) }}</span>
          </span>
        </button>
      </div>
    </section>
    <p v-if="!hasClient" class="text-xs text-muted">{{ t('offers.choose_client_first') }}</p>
  </div>
</template>
